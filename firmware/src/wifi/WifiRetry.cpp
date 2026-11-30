#include "wifi/WifiRetry.h"

PortalStep nextPortalStep(const PortalState &s) {
  // Kết nối đã trở lại (broker lên lại, hay lần thử vào được Wi-Fi cũ): khởi động lại về chế độ thường
  if (s.brokerConnected) return PortalStep::Restart;
  if (s.attempting && s.wifiConnected) return PortalStep::Restart;
  // Điện thoại vào mạng cài đặt giữa lúc thử: dừng dò kênh ngay để không làm rớt nó
  if (s.attempting && s.phonesOnSetupNetwork > 0) return PortalStep::StopAttempt;
  // Phép trừ không dấu vẫn đúng khi millis() quay vòng sau 49 ngày
  if (s.attempting) return s.now - s.attemptStartedAt >= WIFI_RETRY_ATTEMPT_MS ? PortalStep::StopAttempt : PortalStep::Wait;
  // Mạng cài đặt mở vì broker (Wi-Fi vẫn lên): ESP32 tự nối lại Wi-Fi, chỉ chờ broker
  if (!s.wifiWasDown) return PortalStep::Wait;
  // Có người đang cài: thử Wi-Fi sẽ đổi kênh và làm rớt điện thoại của họ
  if (s.phonesOnSetupNetwork > 0) return PortalStep::Wait;
  return s.now - s.lastAttemptAt >= WIFI_RETRY_INTERVAL_MS ? PortalStep::StartAttempt : PortalStep::Wait;
}
