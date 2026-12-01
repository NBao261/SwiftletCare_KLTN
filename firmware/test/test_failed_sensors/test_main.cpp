// Unit test tên cảm biến lỗi trong cảnh báo SENSOR_FAULT / RS485_BUS_FAILURE (THREAT-FR-013) — pio test -e native
#include "sensors/FailedSensors.h"
#include <unity.h>

void setUp() {}
void tearDown() {}

static const SensorReadStatus ALL_OK = {true, true, true, true, true};

void test_names_only_the_sensors_that_did_not_answer() {
  SensorReadStatus status = ALL_OK;
  status.nh3Ok = false;
  status.co2Ok = false;
  char keys[48], names[96];
  describeFailedSensors(status, keys, sizeof keys, names, sizeof names);
  TEST_ASSERT_EQUAL_STRING("co2,nh3", keys);
  TEST_ASSERT_EQUAL_STRING("CO2, NH3", names);
}

void test_the_temperature_humidity_module_gives_both_keys() {
  SensorReadStatus status = ALL_OK;
  status.tempHumidOk = false;
  char keys[48], names[96];
  describeFailedSensors(status, keys, sizeof keys, names, sizeof names);
  TEST_ASSERT_EQUAL_STRING("temperature,humidity", keys);
  TEST_ASSERT_EQUAL_STRING("nhiệt độ và độ ẩm", names);
}

void test_all_down_fits_the_alert_slots() {
  SensorReadStatus status = {false, false, false, false, false};
  char keys[48], names[96];
  describeFailedSensors(status, keys, sizeof keys, names, sizeof names);
  TEST_ASSERT_EQUAL_STRING("sound,co2,nh3,light,temperature,humidity", keys);
  TEST_ASSERT_EQUAL_STRING("tiếng ồn, CO2, NH3, ánh sáng, nhiệt độ và độ ẩm", names);
}

void test_nothing_failed_gives_empty_text_and_small_buffers_never_overflow() {
  char keys[48] = "x", names[96] = "x";
  describeFailedSensors(ALL_OK, keys, sizeof keys, names, sizeof names);
  TEST_ASSERT_EQUAL_STRING("", keys);
  TEST_ASSERT_EQUAL_STRING("", names);

  SensorReadStatus status = {false, false, true, true, true};
  char small[9]; // "sound" vừa, ",co2" thì không: bỏ cả phần, không cắt dở
  describeFailedSensors(status, small, sizeof small, names, sizeof names);
  TEST_ASSERT_EQUAL_STRING("sound", small);
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_names_only_the_sensors_that_did_not_answer);
  RUN_TEST(test_the_temperature_humidity_module_gives_both_keys);
  RUN_TEST(test_all_down_fits_the_alert_slots);
  RUN_TEST(test_nothing_failed_gives_empty_text_and_small_buffers_never_overflow);
  return UNITY_END();
}
