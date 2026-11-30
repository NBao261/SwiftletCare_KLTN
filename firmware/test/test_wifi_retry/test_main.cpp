// Unit test việc thử lại Wi-Fi đã lưu lúc đang phát mạng cài đặt (FARM-FR-003b) — pio test -e native
#include "wifi/WifiRetry.h"
#include <unity.h>

#define ASSERT_STEP(expected, state) TEST_ASSERT_EQUAL_INT((int)(expected), (int)nextPortalStep(state))

void setUp() {}
void tearDown() {}

// Mạng cài đặt mở vì Wi-Fi không vào được, lúc t = 0, chưa ai vào
static PortalState wifiDown(uint32_t now) {
  PortalState s{};
  s.now = now;
  s.wifiWasDown = true;
  return s;
}

void test_retries_the_saved_wifi_every_interval_when_nobody_is_setting_up() {
  ASSERT_STEP(PortalStep::Wait, wifiDown(WIFI_RETRY_INTERVAL_MS - 1));
  ASSERT_STEP(PortalStep::StartAttempt, wifiDown(WIFI_RETRY_INTERVAL_MS));
}

void test_does_not_retry_while_a_phone_is_on_the_setup_network() {
  PortalState s = wifiDown(WIFI_RETRY_INTERVAL_MS * 3);
  s.phonesOnSetupNetwork = 1;
  ASSERT_STEP(PortalStep::Wait, s);
}

void test_an_attempt_that_reaches_the_router_restarts_and_one_that_does_not_stops() {
  PortalState s = wifiDown(1000);
  s.attempting = true;
  s.attemptStartedAt = 1000;
  ASSERT_STEP(PortalStep::Wait, s);
  s.wifiConnected = true;
  ASSERT_STEP(PortalStep::Restart, s); // router đã lên lại
  s.wifiConnected = false;
  s.now = 1000 + WIFI_RETRY_ATTEMPT_MS;
  ASSERT_STEP(PortalStep::StopAttempt, s);
}

void test_a_phone_joining_during_an_attempt_stops_it_at_once() {
  PortalState s = wifiDown(1000);
  s.attempting = true;
  s.attemptStartedAt = 1000;
  s.phonesOnSetupNetwork = 1;
  ASSERT_STEP(PortalStep::StopAttempt, s);
  s.wifiConnected = true; // đã vào được Wi-Fi cũ thì vẫn khởi động lại
  ASSERT_STEP(PortalStep::Restart, s);
}

void test_the_next_attempt_waits_a_full_interval_after_the_last_one() {
  PortalState s = wifiDown(WIFI_RETRY_INTERVAL_MS + 20000);
  s.lastAttemptAt = WIFI_RETRY_INTERVAL_MS;
  ASSERT_STEP(PortalStep::Wait, s);
  s.now = WIFI_RETRY_INTERVAL_MS * 2;
  ASSERT_STEP(PortalStep::StartAttempt, s);
}

void test_opened_for_the_broker_it_only_waits_for_the_broker_then_restarts() {
  PortalState s{};
  s.now = WIFI_RETRY_INTERVAL_MS * 10;
  s.wifiConnected = true; // Wi-Fi vẫn lên, chỉ broker không tới được
  ASSERT_STEP(PortalStep::Wait, s);
  s.brokerConnected = true;
  ASSERT_STEP(PortalStep::Restart, s);
}

void test_millis_wrap_around_keeps_the_interval() {
  PortalState s = wifiDown(100);           // millis() vừa quay vòng
  s.lastAttemptAt = 0xFFFFFFFFUL - 1000UL; // lần thử trước ngay trước khi quay vòng
  ASSERT_STEP(PortalStep::Wait, s);
  s.now = WIFI_RETRY_INTERVAL_MS;
  ASSERT_STEP(PortalStep::StartAttempt, s);
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_retries_the_saved_wifi_every_interval_when_nobody_is_setting_up);
  RUN_TEST(test_does_not_retry_while_a_phone_is_on_the_setup_network);
  RUN_TEST(test_an_attempt_that_reaches_the_router_restarts_and_one_that_does_not_stops);
  RUN_TEST(test_a_phone_joining_during_an_attempt_stops_it_at_once);
  RUN_TEST(test_the_next_attempt_waits_a_full_interval_after_the_last_one);
  RUN_TEST(test_opened_for_the_broker_it_only_waits_for_the_broker_then_restarts);
  RUN_TEST(test_millis_wrap_around_keeps_the_interval);
  return UNITY_END();
}
