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

void test_a_single_missed_read_is_not_a_fault() {
  SensorFaultConfirm confirm;
  SensorReadStatus confirmed;
  SensorReadStatus missLight = ALL_OK;
  missLight.lightOk = false;
  // Lỡ xen kẽ (như ánh sáng, nhiệt ẩm cuối bus trên nhà thật) không bao giờ thành lỗi
  for (int i = 0; i < 50; i++) {
    TEST_ASSERT_EQUAL(0, confirm.update(i % 3 ? ALL_OK : missLight, 10, confirmed));
    TEST_ASSERT_TRUE(confirmed.lightOk);
  }
  // 9 lần liền vẫn chưa, lần thứ 10 thì là lỗi
  for (int i = 0; i < 9; i++) TEST_ASSERT_EQUAL(0, confirm.update(missLight, 10, confirmed));
  TEST_ASSERT_EQUAL(1, confirm.update(missLight, 10, confirmed));
  TEST_ASSERT_FALSE(confirmed.lightOk);
  TEST_ASSERT_TRUE(confirmed.tempHumidOk);
  // Còn lỗi thì vẫn báo; đọc được một lần là hết
  TEST_ASSERT_EQUAL(1, confirm.update(missLight, 10, confirmed));
  TEST_ASSERT_EQUAL(0, confirm.update(ALL_OK, 10, confirmed));
  TEST_ASSERT_TRUE(confirmed.lightOk);
}

void test_each_sensor_keeps_its_own_streak() {
  SensorFaultConfirm confirm;
  SensorReadStatus confirmed;
  SensorReadStatus nh3Down = ALL_OK;
  nh3Down.nh3Ok = false;
  SensorReadStatus bothDown = nh3Down;
  bothDown.co2Ok = false;
  for (int i = 0; i < 5; i++) confirm.update(nh3Down, 10, confirmed);
  for (int i = 0; i < 4; i++) confirm.update(bothDown, 10, confirmed);
  TEST_ASSERT_EQUAL(1, confirm.update(bothDown, 10, confirmed)); // NH3 đủ 10, CO2 mới 5
  TEST_ASSERT_FALSE(confirmed.nh3Ok);
  TEST_ASSERT_TRUE(confirmed.co2Ok);
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_names_only_the_sensors_that_did_not_answer);
  RUN_TEST(test_the_temperature_humidity_module_gives_both_keys);
  RUN_TEST(test_all_down_fits_the_alert_slots);
  RUN_TEST(test_nothing_failed_gives_empty_text_and_small_buffers_never_overflow);
  RUN_TEST(test_a_single_missed_read_is_not_a_fault);
  RUN_TEST(test_each_sensor_keeps_its_own_streak);
  return UNITY_END();
}
