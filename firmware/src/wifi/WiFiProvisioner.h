/**
 * WiFiProvisioner – tự phục vụ đổi WiFi không cần cắm USB/nạp lại firmware.
 *
 * Vấn đề: mỗi lần farm đổi router/đổi nhà mạng, hoặc thiết bị bị mang đi chỗ
 * khác, ESP32 sẽ không kết nối được WiFi cũ và trước đây phải sửa Secrets.h
 * rồi nạp lại qua USB — việc này đúng ra không cần Technician (không đụng
 * phần cứng), nên không nên bắt Farm Owner chờ Technician chỉ vì đổi WiFi.
 *
 * Giải pháp: nếu WiFi đã lưu (NVS hoặc mặc định Secrets.h) kết nối thất bại —
 * HOẶC WiFi vẫn lên nhưng MQTT broker không connect được quá lâu dù đã thử
 * mDNS tự tìm ("swiftletcare-broker.local", xem
 * MQTTManager::resolveBrokerViaMdns()/isBrokerUnreachable()) — ESP32 tự phát
 * 1 mạng WiFi tạm ("SwiftletCare-Setup-<deviceId>"). Ai đó (Farm Owner, không
 * cần kỹ thuật) lấy điện thoại kết nối vào, trình duyệt tự mở trang nhập lại
 * WiFi và/hoặc IP MQTT broker (captive portal, chỉ cần dùng khi mDNS không
 * hoạt động được, VD mạng chặn multicast) — nhập xong, ESP32 lưu vào NVS và
 * khởi động lại. Không cần Web Dashboard, không cần Technician, không đổi
 * device ID/mật khẩu broker (flash lúc xuất xưởng, tools/flash_identity.py).
 */
#pragma once
#include <Arduino.h>
#include <ESPAsyncWebServer.h>

namespace WiFiProvisioner {

/**
 * Nạp WiFi đã lưu (NVS, hoặc mặc định Secrets.h nếu chưa từng cấu hình qua
 * portal) và thử kết nối trong tối đa ~10s. Trả về true nếu kết nối được.
 */
bool tryConnect();

/**
 * Gọi khi tryConnect() thất bại. Chuyển ESP32 sang AP-mode, phát WiFi tạm,
 * gắn route vào `server` (dùng chung AsyncWebServer với OTA — chỉ 1 instance
 * được nghe cổng 80) để phục vụ trang nhập WiFi mới. Không block — các task
 * cảm biến/relay/PID vẫn chạy bình thường (REL-NFR-001, offline resilience).
 */
void startCaptivePortal(AsyncWebServer &server);

/** Gọi trong loop() để DNS server xử lý captive-portal redirect. No-op nếu portal không chạy. */
void handleDnsLoop();

/** true nếu đang ở AP-mode chờ người dùng nhập WiFi mới */
bool isPortalActive();

/**
 * Gọi trong loop() khi portal đang chạy: Wi-Fi đã lưu được thử lại mỗi 5 phút lúc không ai vào mạng cài đặt
 * (router chỉ tắt tạm thì không kẹt ở AP-mode); kết nối trở lại thì khởi động lại về chế độ thường (WifiRetry).
 */
void tickPortal(bool brokerConnected);

} // namespace WiFiProvisioner
