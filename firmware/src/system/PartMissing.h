/**
 * PartMissing – một bộ phận board đã từng có (cờ NVS) mà nay không trả lời liền một khoảng thì tính là mất
 *
 * C++ thuần, chỉ header, để chạy unit test trên host: pio test -e native.
 * Dùng cho module loa ru và thẻ nhớ (THREAT-FR-006) và mạch đo dòng ADS1115 (THREAT-FR-014): board chưa từng có
 * bộ phận đó (bo trong kho, Zone không lắp loa, bo dev không gắn ADS1115) không bao giờ báo mất.
 */
#pragma once
#include <stdint.h>

class PartMissing {
public:
  /**
   * @param seen     board đã từng thấy bộ phận này
   * @param ready    lúc này bộ phận trả lời
   * @param confirmMs bao lâu không trả lời mới tính là mất (cắm lại thẻ, I2C chập chờn một lần không thành lỗi)
   * @return true khi đang mất
   */
  bool update(bool seen, bool ready, uint32_t nowMs, uint32_t confirmMs) {
    if (!seen || ready) {
      _counting = false;
      return false;
    }
    if (!_counting) {
      _counting = true;
      _sinceMs = nowMs;
    }
    return nowMs - _sinceMs >= confirmMs;
  }

private:
  bool _counting = false;
  uint32_t _sinceMs = 0;
};
