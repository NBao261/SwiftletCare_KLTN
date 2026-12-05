/**
 * RemoteOta – tải firmware từ URL rồi ghi vào phân vùng OTA dự phòng (Flow 15 bước 4)
 *
 * Bản mới chỉ được khởi động khi tải đủ và SHA-256 khớp với giá trị backend gửi kèm
 * (case 4a/4b: mất mạng giữa chừng hay file hỏng thì thiết bị vẫn chạy bản cũ).
 * Chạy đồng bộ trong mqttTask (tự reset watchdog); pidTask ở core kia vẫn điều khiển
 * relay trong lúc tải.
 */
#pragma once

namespace RemoteOta {
/** Gọi khi tải qua mỗi bậc 10 % (0 lúc máy chủ bắt đầu gửi file) */
using ProgressFn = void (*)(int percent);

/**
 * nullptr = đã ghi xong và đặt phân vùng khởi động, caller restart để chạy bản mới.
 * Lỗi: lý do gửi backend trong heartbeat (`otaError`): BAD_URL, CONNECT, HTTP_<mã>, NO_LENGTH,
 * NO_SPACE, INCOMPLETE, SHA_MISMATCH, WRITE_FAILED. Chuỗi tĩnh, đúng tới lần gọi sau.
 */
const char *download(const char *url, const char *sha256Hex, ProgressFn onProgress);
} // namespace RemoteOta
