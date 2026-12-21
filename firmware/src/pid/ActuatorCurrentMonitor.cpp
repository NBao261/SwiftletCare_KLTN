#include "ActuatorCurrentMonitor.h"

void ActuatorCurrentMonitor::resetTimers() {
  _onBadMs = _onGoodMs = _offBadMs = _offGoodMs = 0;
}

void ActuatorCurrentMonitor::relearn() {
  _normalA = 0;
  _fault = Fault::NONE;
  _verifiedOn = _verifiedOff = false;
  _learning = false;
  resetTimers();
}

void ActuatorCurrentMonitor::setNormal(float normalA) {
  _normalA = normalA > 0 ? normalA : 0;
  _learning = false;
  resetTimers();
}

bool ActuatorCurrentMonitor::update(bool relayOn, bool currentOk, float currentA, uint32_t nowMs) {
  // Khoảng vừa qua tính theo trạng thái relay ở lần đọc trước, như PumpDryMonitor
  uint32_t dt = _hasLast ? nowMs - _lastMs : 0;
  bool wasOn = _lastOn;
  _hasLast = true;
  _lastOn = relayOn;
  _lastMs = nowMs;
  if (!currentOk) return false;

  if (!learned()) {
    if (!relayOn || currentA < MIN_LOAD_A) {
      // Lần BẬT ngắn hơn LEARN_MS, hoặc tải gần như không có dòng (hỏng ngay lần học đầu): chờ lần sau,
      // để mức học được chỉ gồm lúc tải thật sự chạy
      _learning = false;
    } else {
      if (!_learning) {
        _learning = true;
        _learnSinceMs = nowMs;
        _learnSum = 0;
        _learnSamples = 0;
      }
      _learnSum += currentA;
      _learnSamples++;
      if (nowMs - _learnSinceMs >= LEARN_MS) {
        float mean = _learnSum / _learnSamples;
        _learning = false;
        // Tải chạy được: lỗi đo theo mức sàn lúc chưa học (nếu có) hết, từ nay so với mức vừa học
        bool hadFault = _fault != Fault::NONE;
        _normalA = mean;
        _fault = Fault::NONE;
        _verifiedOn = true;  // vừa chạy có dòng đủ LEARN_MS
        resetTimers();
        return hadFault;
      }
    }
  }

  // Chỉ cộng khi relay giữ nguyên trạng thái giữa 2 lần đọc: lúc vừa đổi, dòng còn đang lên hoặc xuống
  if (relayOn == wasOn) {
    if (relayOn) {
      bool bad = currentA < MIN_LOAD_A;  // BẬT: chỉ lỗi khi gần như không có dòng (BR-32)
      if (bad) { _onBadMs += dt; _onGoodMs = 0; } else { _onGoodMs += dt; _onBadMs = 0; }
    } else {
      bool bad = currentA > (learned() ? OFF_MAX_RATIO * _normalA : MIN_LOAD_A);
      if (bad) { _offBadMs += dt; _offGoodMs = 0; } else { _offGoodMs += dt; _offBadMs = 0; }
    }
  }

  // Bằng chứng chạy đúng: đếm trước khi lỗi đóng (resetTimers xoá các bộ đếm)
  if (_onGoodMs >= HOLD_MS) _verifiedOn = true;
  if (_offGoodMs >= HOLD_MS) _verifiedOff = true;

  Fault before = _fault;
  if (_fault == Fault::NONE) {
    if (_onBadMs >= HOLD_MS) _fault = Fault::NO_CURRENT_WHILE_ON;
    else if (_offBadMs >= HOLD_MS) _fault = Fault::CURRENT_WHILE_OFF;
  } else if ((_fault == Fault::NO_CURRENT_WHILE_ON && _onGoodMs >= HOLD_MS)
             || (_fault == Fault::CURRENT_WHILE_OFF && _offGoodMs >= HOLD_MS)) {
    _fault = Fault::NONE;
  }
  if (_fault == Fault::NO_CURRENT_WHILE_ON) _verifiedOn = false;
  if (_fault == Fault::CURRENT_WHILE_OFF) _verifiedOff = false;
  if (_fault != before) resetTimers();
  return _fault != before;
}
