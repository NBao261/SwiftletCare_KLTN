/**
 * WifiRetry – lúc đang phát mạng cài đặt Wi-Fi, mỗi vòng loop() nên làm gì (FARM-FR-003b)
 *
 * C++ thuần (không include Arduino) để chạy unit test trên host: pio test -e native
 *
 * Mạng cài đặt mở khi Wi-Fi đã lưu không vào được. Router có thể chỉ tắt tạm (mất điện cả nhà, router khởi động
 * chậm hơn ESP32): không thử lại thì thiết bị kẹt ở mạng cài đặt, mất kết nối tới khi có người tới cài lại. Nên
 * định kỳ thử lại Wi-Fi đã lưu, chỉ khi không có điện thoại nào đang vào mạng cài đặt (đổi kênh làm rớt điện thoại),
 * và khởi động lại khi kết nối trở lại để tắt mạng cài đặt, bật lại OTA.
 */
#pragma once
#include <stdint.h>

// Hằng số kỹ thuật chọn tay (Report 3 §4.5)
static const uint32_t WIFI_RETRY_INTERVAL_MS = 5UL * 60UL * 1000UL; // thử lại Wi-Fi đã lưu mỗi 5 phút
static const uint32_t WIFI_RETRY_ATTEMPT_MS = 15UL * 1000UL;        // mỗi lần thử chờ tối đa 15 giây

enum class PortalStep { Wait, StartAttempt, StopAttempt, Restart };

struct PortalState {
  uint32_t now;              // millis()
  bool wifiWasDown;          // mạng cài đặt mở vì Wi-Fi không vào được (không phải vì broker)
  bool attempting;           // đang thử lại Wi-Fi đã lưu
  uint32_t attemptStartedAt;
  uint32_t lastAttemptAt;    // lần thử gần nhất, hoặc lúc mở mạng cài đặt
  bool wifiConnected;
  bool brokerConnected;
  int phonesOnSetupNetwork;
};

PortalStep nextPortalStep(const PortalState &state);
