/**
 * FailedSensors – cảm biến RS485 nào không trả lời ở chu kỳ đọc này, để cảnh báo nói rõ tên (THREAT-FR-013)
 *
 * C++ thuần (không include Arduino) để chạy unit test trên host: pio test -e native
 *
 * Khoá gửi backend trùng tên bộ phận ở màn Kiểm tra thiết bị: sound, co2, nh3, light, temperature, humidity
 * (module nhiệt độ + độ ẩm là một nên lỗi thì có cả hai khoá).
 */
#pragma once
#include <stddef.h>

struct SensorReadStatus {
  bool noiseOk;
  bool co2Ok;
  bool nh3Ok;
  bool lightOk;
  bool tempHumidOk;
};

/** keys: "nh3,co2" cho backend; names: "NH3, CO2" để ghi vào câu cảnh báo. Không có cảm biến lỗi thì cả hai rỗng */
void describeFailedSensors(const SensorReadStatus &status, char *keys, size_t keysSize, char *names, size_t namesSize);

/**
 * Một lần đọc lỡ trên bus (timeout, sai CRC) chỉ làm số đo chu kỳ đó cũ; cảm biến chỉ tính là lỗi khi
 * lỡ liền `confirmCycles` chu kỳ (THREAT-FR-013, Report 3 §4.5). Gọi update() đúng một lần mỗi chu kỳ đọc.
 */
class SensorFaultConfirm {
public:
  /** confirmed: false = cảm biến đã lỗi liền đủ số chu kỳ. Trả về số cảm biến đó */
  int update(const SensorReadStatus &cycle, int confirmCycles, SensorReadStatus &confirmed);

private:
  int streaks[5] = {0, 0, 0, 0, 0};
};
