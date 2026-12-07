#include "sensors/FailedSensors.h"
#include <string.h>

namespace {

struct SensorEntry {
  bool SensorReadStatus::*ok;
  const char *keys;
  const char *name;
};

// Thứ tự trên bus RS485 (ID1…ID5)
const SensorEntry SENSORS[] = {
    {&SensorReadStatus::noiseOk, "sound", "tiếng ồn"},
    {&SensorReadStatus::co2Ok, "co2", "CO2"},
    {&SensorReadStatus::nh3Ok, "nh3", "NH3"},
    {&SensorReadStatus::lightOk, "light", "ánh sáng"},
    {&SensorReadStatus::tempHumidOk, "temperature,humidity", "nhiệt độ và độ ẩm"},
};

// Nối thêm `part` (kèm dấu phân cách khi đã có chữ); không vừa thì bỏ cả phần đó, không cắt giữa chừng
void append(char *out, size_t size, const char *separator, const char *part) {
  size_t used = strlen(out);
  size_t extra = (used ? strlen(separator) : 0) + strlen(part);
  if (used + extra >= size) return;
  if (used) strcat(out, separator);
  strcat(out, part);
}

} // namespace

void describeFailedSensors(const SensorReadStatus &status, char *keys, size_t keysSize, char *names, size_t namesSize) {
  if (keysSize) keys[0] = '\0';
  if (namesSize) names[0] = '\0';
  for (const SensorEntry &sensor : SENSORS) {
    if (status.*(sensor.ok)) continue;
    append(keys, keysSize, ",", sensor.keys);
    append(names, namesSize, ", ", sensor.name);
  }
}

int SensorFaultConfirm::update(const SensorReadStatus &cycle, int confirmCycles, SensorReadStatus &confirmed) {
  int failed = 0;
  for (size_t i = 0; i < sizeof SENSORS / sizeof SENSORS[0]; i++) {
    bool ok = cycle.*(SENSORS[i].ok);
    streaks[i] = ok ? 0 : (streaks[i] < confirmCycles ? streaks[i] + 1 : confirmCycles);
    bool down = streaks[i] >= confirmCycles;
    confirmed.*(SENSORS[i].ok) = !down;
    if (down) failed++;
  }
  return failed;
}
