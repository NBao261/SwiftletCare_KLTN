/**
 * PIDController.cpp – Fuzzy/threshold closed-loop control + threat detection
 * SRS: ENV-FR-010..019, THREAT-FR-006, THREAT-FR-011, THREAT-FR-013
 */
#include "PIDController.h"
#include "FuzzyControl.h"
#include "PumpDryMonitor.h"
#include "WeatherCompensation.h"
#include "mqtt/MQTTManager.h"
#include "config/Config.h"
#include <Arduino.h>

// ── PIDLoop (generic PID algorithm, reserved for future proportional control) ──

PIDLoop::PIDLoop(float kp, float ki, float kd, float setpoint)
    : _kp(kp), _ki(ki), _kd(kd), _setpoint(setpoint) {}

float PIDLoop::compute(float measurement, unsigned long dt) {
  float error = _setpoint - measurement;
  float dtSec = dt / 1000.0f;
  if (dtSec <= 0) dtSec = 0.01f;

  _integral += error * dtSec;
  if (_integral > 100.0f) _integral = 100.0f;
  if (_integral < -100.0f) _integral = -100.0f;

  float derivative = (error - _prevError) / dtSec;
  _prevError = error;

  return _kp * error + _ki * _integral + _kd * derivative;
}

void PIDLoop::setSetpoint(float sp) { _setpoint = sp; }
void PIDLoop::reset() { _integral = 0; _prevError = 0; }

// ── RelayState implementation (Guide §8: kích mức CAO) ───────────────────────

void RelayState::init() {
  pinMode(PIN_RELAY_MISTING, OUTPUT);
  pinMode(PIN_RELAY_SPEAKER, OUTPUT);
  pinMode(PIN_RELAY_VENTILATION, OUTPUT);
  pinMode(PIN_RELAY_SPARE, OUTPUT);
  digitalWrite(PIN_RELAY_MISTING, LOW);
  digitalWrite(PIN_RELAY_SPEAKER, LOW);
  digitalWrite(PIN_RELAY_VENTILATION, LOW);
  digitalWrite(PIN_RELAY_SPARE, LOW); // IN4 dự phòng — luôn TẮT
}

void RelayState::applyRelay(int pin, bool state) {
  // Jumper đặt kích mức CAO (Guide §8): HIGH = bật. Dùng RELAY_ACTIVE_HIGH
  // (Config.h) thay vì hardcode HIGH — đổi board sang active-low sau này chỉ
  // cần đổi 1 macro, không phải sửa lại logic ở đây.
  digitalWrite(pin, (state == RELAY_ACTIVE_HIGH) ? HIGH : LOW);
}

// Field names/cấu trúc khớp backend/src/types/domain.ts RelayStatusPayload.
// control_mode của cả thiết bị: MANUAL nếu CÓ BẤT KỲ relay nào đang bị override.
// Chế độ và thời gian còn lại của từng relay gửi trong `relays` (BR-20).
bool RelayState::anyOverride() const { return overrides.any(); }

String RelayState::toJson(bool withRemaining, const char *commandId) const {

  String json = "{";
  json += "\"deviceId\":\"" + String(Config::deviceId) + "\",";
  json += "\"relay_states\":{";
  json += "\"misting\":" + String(misting ? "true" : "false") + ",";
  json += "\"speaker\":" + String(speaker ? "true" : "false") + ",";
  json += "\"ventilation\":" + String(ventilation ? "true" : "false");
  json += "},";
  json += "\"control_mode\":\"" + String(anyOverride() ? "MANUAL" : "AUTO") + "\",";
  json += "\"relays\":{";
  uint32_t now = millis();
  for (uint8_t i = 0; i < RELAY_CHANNEL_COUNT; i++) {
    RelayChannel channel = static_cast<RelayChannel>(i);
    if (i > 0) json += ",";
    json += "\"" + String(relayChannelName(channel)) + "\":{\"mode\":\"";
    json += overrides.active(channel) ? "MANUAL\"" : "AUTO\"";
    if (withRemaining && overrides.active(channel))
      json += ",\"remaining_ms\":" + String(overrides.remainingMs(channel, now));
    json += "}";
  }
  json += "}";
  if (commandId && commandId[0]) json += ",\"commandId\":\"" + String(commandId) + "\"";
  json += "}";
  return json;
}

namespace PIDController {

// THREAT-FR-011: phát hiện bơm khô + chốt ngừng phun tới hết đợt (PumpDryMonitor.h).
// Cập nhật trong handleThreatAlerts() — chạy mỗi chu kỳ bất kể relay.misting do
// AUTO hay Manual Override đặt. autoMistingDemand = bộ mờ đang muốn phun, lưu
// riêng vì khi đang chốt thì relay.mistingPct bị ép về 0. autoDemandKnown = chu kỳ
// này có số đo hợp lệ để tính nhu cầu; số đo hỏng cho nhu cầu 0 nhưng KHÔNG có
// nghĩa là hết đợt phun (xem PumpDryMonitor.h).
static PumpDryMonitor pumpMonitor;
static bool autoMistingDemand = false;
static bool autoDemandKnown = false;
// ENV-FR-029 — offset bù thời tiết; ghi ở mqttTask, đọc ở pidTask, cả hai giữ dataMutex
static WeatherCompensation weatherCompensation;

static uint8_t toPct(float duty) { return (uint8_t)lroundf(duty * 100.0f); }

// Hệ số mờ + cửa sổ đọc lại mỗi chu kỳ: topic `config` (mqttTask) đổi được lúc chạy
static FuzzyControl::Tuning currentTuning() {
  FuzzyControl::Tuning t;
  t.humidityBand = Config::fuzzyHumidityBand;
  t.tempBand = Config::fuzzyTempBand;
  t.fanDryLevel = Config::fuzzyFanDryLevel / 100.0f;
  return t;
}
static uint32_t windowMs() { return (uint32_t)Config::fuzzyWindowSec * 1000UL; }

// ENV-FR-010 (v1.24.0): logic mờ độ ẩm + nhiệt độ → % phun, chạy theo tỉ lệ
// thời gian BẬT trong cửa sổ Config::fuzzyWindowSec (xem FuzzyControl.h). Phun sương
// vừa tăng ẩm vừa hạ nhiệt nên trời nóng thì phun sớm hơn, ẩm đã cao thì tắt.
void runHumidityControl(float humidity, float temperature, RelayState &relay) {
  if (relay.overrides.active(RELAY_MISTING)) return;

  float duty = FuzzyControl::mistingDemand(humidity, temperature, Config::humidityMin,
                                           Config::humidityMax, Config::tempMax, currentTuning());
  autoDemandKnown = FuzzyControl::inputsValid(temperature, humidity);
  // PumpDryMonitor theo dõi nhu cầu của bộ mờ, trước offset: ENV-FR-029 — offset không đổi chốt bơm khô
  autoMistingDemand = duty > 0.0f;
  // BR-38 — tin `compensation` tới trước NTP được áp khi đã có đồng hồ
  time_t nowSec = time(nullptr);
  weatherCompensation.resolvePending(nowSec > 1700000000 ? (uint64_t)nowSec * 1000ULL : 0, millis());
  float weatherOffset = weatherCompensation.current(millis(), MQTTManager::isConnected());
  // Số đo hỏng vẫn TẮT bơm (THREAT-FR-013); ẩm đã tới humidity_max thì không bù dương (ENV-FR-010)
  duty = WeatherCompensation::mistingDuty(duty, weatherOffset, autoDemandKnown, humidity >= Config::humidityMax);
  // Bơm khô đã phát hiện ở đợt này → ngừng phun tới hết đợt để bảo vệ bơm
  if (pumpMonitor.blocked()) duty = 0.0f;
  relay.mistingPct = toPct(duty);
  relay.misting = FuzzyControl::timeProportionalOn(duty, millis(), windowMs(), 0);
  relay.applyRelay(PIN_RELAY_MISTING, relay.misting);

  if (relay.mistingPct > 0) {
    Serial.println("[FUZZY] MISTING " + String(relay.mistingPct) + "% → " + (relay.misting ? "ON" : "OFF") +
                   " (humidity=" + String(humidity, 1) + "% temp=" + String(temperature, 1) + "°C" +
                   (weatherOffset != 0.0f ? " weather=" + String(weatherOffset, 1) + "%" : "") + ")");
  }
}

void setWeatherCompensation(float offsetPct, uint64_t expiresAtEpochMs, uint64_t nowEpochMs) {
  weatherCompensation.receive(offsetPct, expiresAtEpochMs, nowEpochMs, millis());
}

// ENV-FR-011 (SRS v2.0.0): logic mờ nhiệt độ + độ ẩm → % quạt. NH3/CO2 không
// còn là đầu vào và không còn chốt "khí vượt ngưỡng thì ép quạt 100%" — hai chỉ
// số này chỉ theo dõi + cảnh báo ở backend. Số đo không hợp lệ → nhu cầu 0
// (FuzzyControl::inputsValid, THREAT-FR-013).
void runVentilationControl(float temperature, float humidity, RelayState &relay) {
  if (relay.overrides.active(RELAY_VENTILATION)) return;

  float duty = FuzzyControl::ventilationDemand(temperature, humidity, Config::tempMax, Config::humidityMin,
                                               currentTuning());
  relay.ventilationPct = toPct(duty);
  // Lệch nửa cửa sổ so với phun sương: tránh vừa phun vừa hút hơi ẩm ra ngoài.
  relay.ventilation = FuzzyControl::timeProportionalOn(duty, millis(), windowMs(), windowMs() / 2);
  relay.applyRelay(PIN_RELAY_VENTILATION, relay.ventilation);

  if (relay.ventilationPct > 0) {
    Serial.println("[FUZZY] FAN " + String(relay.ventilationPct) + "% → " + (relay.ventilation ? "ON" : "OFF") +
                   " (temp=" + String(temperature, 1) + "°C humidity=" + String(humidity, 1) + "%)");
  }
}

// ── Manual Override (ENV-FR-016..018) ──────────────────────────────────────

void setManualOverride(const char *relayName, bool state, unsigned long durationMs, RelayState &relay) {
  RelayChannel channel;
  if (!relayChannelFromName(relayName, channel)) {
    Serial.println("[PID] MANUAL OVERRIDE: relayName không hợp lệ: " + String(relayName));
    return; // không động tới hạn override của các relay khác
  }
  switch (channel) {
  case RELAY_MISTING:
    relay.misting = state;
    relay.mistingPct = state ? 100 : 0;
    relay.applyRelay(PIN_RELAY_MISTING, state);
    break;
  case RELAY_SPEAKER:
    relay.speaker = state;
    relay.applyRelay(PIN_RELAY_SPEAKER, state);
    break;
  default:
    relay.ventilation = state;
    relay.ventilationPct = state ? 100 : 0;
    relay.applyRelay(PIN_RELAY_VENTILATION, state);
    break;
  }
  relay.overrides.set(channel, millis(), durationMs);
  Serial.println("[PID] MANUAL OVERRIDE: " + String(relayName) + " = " + String(state ? "ON" : "OFF") + " for " + String(durationMs / 60000) + " min");
}

void clearOverrides(RelayState &relay, const char *relayName) {
  if (strlen(relayName) == 0) {
    relay.overrides.clearAll();
    return;
  }
  RelayChannel channel;
  if (relayChannelFromName(relayName, channel)) relay.overrides.clear(channel);
  else Serial.println("[PID] clear_override: relayName không hợp lệ: " + String(relayName));
}

void checkOverrideExpiry(RelayState &relay) {
  uint32_t now = millis();
  for (uint8_t i = 0; i < RELAY_CHANNEL_COUNT; i++) {
    RelayChannel channel = static_cast<RelayChannel>(i);
    if (relay.overrides.expired(channel, now)) {
      relay.overrides.clear(channel);
      Serial.println("[PID] Manual override EXPIRED → " + String(relayChannelName(channel)) + " back to AUTO");
    }
  }
}

// ── Threat Detection (THREAT-FR-006, 011, 013) ──────────────────────────────

ThreatFlags handleThreatAlerts(const SensorData &data, const RelayState &relay, bool audioPlaying) {
  ThreatFlags flags;
  // THREAT-FR-013: cảm biến đơn lẻ lỗi / toàn bus lỗi
  flags.sensorFault = (data.confirmedFailedCount > 0 && data.confirmedFailedCount < 3);
  flags.busFailure = SensorManager::isBusFailure();

  // THREAT-FR-006: SPEAKER_FAILURE — relay speaker ON + DFPlayer đang phát
  // nhưng dB không tăng so với baseline nền. Guard noiseOk: cảm biến noise
  // timeout ở chu kỳ này → soundDb = NAN → so sánh luôn false, không phải
  // lỗi, chỉ là không đánh giá được ở chu kỳ đó (cùng gốc NaN-comparison
  // như fix runVentilationControl(), thêm cho nhất quán).
  if (relay.speaker && audioPlaying && data.noiseOk && SensorManager::isAudioBaselineReady()) {
    float baseline = SensorManager::getAudioBaseline();
    // speakerDropPct chỉnh theo Zone (EXPERT-FR-008), mặc định 70
    if (baseline > 0 && data.soundDb < baseline * (1.0f - Config::speakerDropPct / 100.0f)) {
      flags.speakerFailure = true;
      Serial.println("[THREAT] ⚠ SPEAKER_FAILURE: dB=" + String(data.soundDb, 1) + " baseline=" + String(baseline, 1));
    }
  }

  // THREAT-FR-011: MISTING_INEFFECTIVE — bơm BẬT cộng dồn đủ lâu trong 1 đợt phun mà độ ẩm
  // không tăng → chốt ngừng phun (runHumidityControl đọc pumpMonitor.blocked()),
  // tự thử lại sau PUMP_DRY_RETRY_MS. Chỉ xét khi độ ẩm còn dưới humidityMin (quanh
  // mục tiêu độ ẩm đứng yên là bình thường). Thời gian + mức tăng chỉnh theo Zone
  // (EXPERT-FR-008). Đợt phun: AUTO = bộ mờ muốn phun; override = relay được ép BẬT.
  bool humidityOk = data.tempHumidOk && isfinite(data.humidity);
  bool mistingManual = relay.overrides.active(RELAY_MISTING);
  bool sensorOk = humidityOk && (mistingManual || autoDemandKnown);
  bool demand = mistingManual ? relay.misting : autoMistingDemand;
  bool fired = pumpMonitor.update(sensorOk, demand, mistingManual, relay.misting, data.humidity,
                                  data.humidity < Config::humidityMin, millis(),
                                  (uint32_t)Config::pumpDryOnSec * 1000UL, Config::pumpDryMinRisePct,
                                  PUMP_DRY_RETRY_MS);
  if (fired) {
    Serial.println("[THREAT] ⚠ MISTING_INEFFECTIVE: bơm BẬT " + String(Config::pumpDryOnSec) +
                   "s nhưng độ ẩm không tăng → ngừng phun, thử lại sau " + String(PUMP_DRY_RETRY_MS / 60000UL) + " phút");
  }
  // Cờ theo MỨC (đang chốt), không theo xung 1 chu kỳ: nếu MQTT rớt đúng lúc phát
  // hiện thì main.cpp gửi lại ở chu kỳ sau cho tới khi gửi được — phun sương đang
  // bị ngắt thì Farm Owner phải được báo.
  flags.pumpDry = pumpMonitor.blocked();
  // Chốt chỉ ngắt được phun TỰ ĐỘNG: đang can thiệp tay thì bơm vẫn chạy (ENV-FR-016) —
  // cảnh báo phải nói đúng điều đó thay vì "đã tự ngừng phun".
  flags.pumpDryWhileManual = flags.pumpDry && mistingManual;

  return flags;
}

} // namespace PIDController
