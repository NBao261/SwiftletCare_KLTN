/**
 * MQTTManager – ESP-IDF esp-mqtt, topic và tài khoản riêng từng thiết bị (Report 4 D3, §7.2).
 * Bản dev nối 1883 không TLS; `esp32prod` nối 8883 với CA ISRG Root X1 (Config.h, MQTT_PORT).
 * SRS: ENV-FR-001, ENV-FR-015, BR-35, NFR-06 c, NFR-10 d
 */
#pragma once
#include "pid/PIDController.h"
#include "sensors/SensorManager.h"
#include <Arduino.h>

namespace MQTTManager {
void begin();
void loop();
bool isConnected();
// true khi connect thất bại liên tiếp quá ngưỡng dù WiFi vẫn lên — dấu hiệu
// IP broker sai/đổi mạng. main.cpp dùng cờ này để tự bật lại captive portal
// (giống lúc WiFi fail) cho phép nhập lại IP broker qua điện thoại.
bool isBrokerUnreachable();

// Đổi Wi-Fi từ xa (lệnh SET_WIFI, FARM-FR-003b): mqttTask giữ yêu cầu, loop() lấy ra và thử Wi-Fi mới
bool takeWifiChange(char *ssid, size_t ssidSize, char *password, size_t passwordSize);
// Thử thất bại, đã về Wi-Fi cũ: heartbeat báo `wifiChange` để backend cho người dùng biết
void noteWifiChangeFailed(const char *ssid);
// Mở được kết nối TCP tới broker (địa chỉ, cổng đang dùng) trong timeoutMs
bool brokerReachable(uint32_t timeoutMs);
// Lúc đổi Wi-Fi MQTT rớt chủ đích: không tính vào ngưỡng mở mạng cài đặt
void resetFailCount();

// Xử lý lệnh và cấu hình đang chờ, trong task đang gọi (mqttTask)
void processInbound();

// Publish (topics Report 4 §7.2: swiftletcare/dev/{deviceId}/...)
void publishTelemetry(const SensorData &data, const RelayState &relay);
// publish* trả true khi đã gửi được (false: mất kết nối/buffer đầy) để caller thử lại
bool publishHeartbeat();
// BR-32, BR-45 — dòng bình thường đã học của tải (0 = bơm phun sương, 1 = quạt), gửi trong heartbeat để
// backend đếm giờ chạy theo dòng; 0 = chưa học, không gửi
void setActuatorBaseline(int load, float normalA);
// THREAT-FR-014: bằng chứng bơm (0), quạt (1) chạy đúng khi BẬT / TẮT, gửi trong heartbeat `actuatorOk`.
// measured = board có mạch đo dòng (không có thì heartbeat không gửi gì); reading = lần đọc dòng gần nhất được
void setActuatorProof(bool measured, bool reading, const bool provenOn[2], const bool provenOff[2]);
bool publishRelayState(const RelayState &relay);
// Vào hàng đợi NVS, gửi QoS 1, xoá khi có PUBACK. resetReason: chỉ cho UNEXPECTED_RESTART
// (THREAT-FR-012) — POWER_ON | WATCHDOG | BROWNOUT | CRASH
struct ActuatorDetails {
  const char *load;   // "misting" | "ventilation" (backend ACTUATOR_LOADS); "" khi lỗi của cả mạch đo dòng
  const char *fault;  // "NO_CURRENT_WHILE_ON" | "CURRENT_WHILE_OFF" | "NO_READING"
  float normalCurrentA;
  float currentA;
};
// actuator: chỉ cho ACTUATOR_FAULT (THREAT-FR-014), gửi kèm load, fault, normalCurrentA, currentA
bool publishAlert(const char *alertType, const char *severity,
                  const char *payload, const char *resetReason = nullptr,
                  const ActuatorDetails *actuator = nullptr, const char *sensors = nullptr);
// Gửi 1 dòng telemetry đã buffer, nguyên văn, QoS 1; true khi broker đã xác nhận (ENV-FR-024)
bool publishBufferedLine(const String &jsonLine);
} // namespace MQTTManager
