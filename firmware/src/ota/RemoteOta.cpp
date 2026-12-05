#include "RemoteOta.h"
#include "RemoteCommand.h"
#include "config/CaCert.h"
#include "config/Config.h"
#include <HTTPClient.h>
#include <Update.h>
#include <WiFiClientSecure.h>
#include <esp_task_wdt.h>
#include <mbedtls/sha256.h>

namespace RemoteOta {

const char *download(const char *url, const char *sha256Hex, ProgressFn onProgress) {
  static char httpReason[12];
  // DF-4: chứng chỉ máy chủ OTA phải do Let's Encrypt cấp; SHA-256 đi kèm lệnh chặn thêm file bị tráo
  WiFiClientSecure client;
  client.setCACert(ISRG_ROOT_X1);
  HTTPClient http;
  http.setTimeout(OTA_READ_TIMEOUT_MS);
  if (!http.begin(client, url)) {
    Serial.println("[OTA] URL không hợp lệ");
    return "BAD_URL";
  }
  int code = http.GET();
  int total = http.getSize();
  if (code != HTTP_CODE_OK || total <= 0) {
    // Cần Content-Length để biết đã tải đủ chưa (case 4a)
    Serial.printf("[OTA] Tải thất bại: HTTP %d, size %d\n", code, total);
    http.end();
    // code < 0: không kết nối được hay bắt tay TLS lỗi (HTTPClient)
    if (code < 0) return "CONNECT";
    if (code != HTTP_CODE_OK) {
      snprintf(httpReason, sizeof httpReason, "HTTP_%d", code);
      return httpReason;
    }
    return "NO_LENGTH";
  }
  if (!Update.begin(total)) {
    Serial.printf("[OTA] Không đủ chỗ cho %d byte: %s\n", total, Update.errorString());
    http.end();
    return "NO_SPACE";
  }

  mbedtls_sha256_context sha;
  mbedtls_sha256_init(&sha);
  mbedtls_sha256_starts(&sha, 0);
  static uint8_t buf[1024]; // static: stack mqttTask còn phải gánh TLS
  WiFiClient *stream = http.getStreamPtr();
  int written = 0;
  int reported = -1;
  while (written < total) {
    int step = otaProgressStep(written, total, reported);
    if (step >= 0) onProgress(reported = step);
    esp_task_wdt_reset();
    int n = stream->readBytes(buf, min((int)sizeof buf, total - written));
    if (n <= 0) break; // hết thời gian chờ đọc = mất mạng giữa chừng
    mbedtls_sha256_update(&sha, buf, n);
    if (Update.write(buf, n) != (size_t)n) break;
    written += n;
  }
  uint8_t digest[32];
  mbedtls_sha256_finish(&sha, digest);
  mbedtls_sha256_free(&sha);
  http.end();

  if (written != total) {
    Serial.printf("[OTA] Dừng ở %d/%d byte — giữ firmware cũ\n", written, total);
    Update.abort();
    return "INCOMPLETE";
  }
  if (!sha256HexMatches(sha256Hex, digest)) {
    Serial.println("[OTA] SHA-256 không khớp — giữ firmware cũ");
    Update.abort();
    return "SHA_MISMATCH";
  }
  if (!Update.end()) {
    Serial.printf("[OTA] Ghi phân vùng thất bại: %s\n", Update.errorString());
    return "WRITE_FAILED";
  }
  return nullptr;
}

} // namespace RemoteOta
