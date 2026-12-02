// Unit test âm lượng loa ru đổi ngay khi đang phát (ENV-FR-013c) — pio test -e native
#include "audio/SpeakerVolume.h"
#include <unity.h>

using namespace SpeakerVolume;

void setUp() {}
void tearDown() {}

void test_clamps_to_the_30_levels_of_the_module() {
  TEST_ASSERT_EQUAL_INT(0, clampLevel(-5));
  TEST_ASSERT_EQUAL_INT(20, clampLevel(20));
  TEST_ASSERT_EQUAL_INT(30, clampLevel(99));
}

void test_a_new_level_while_playing_is_sent_at_once() {
  TEST_ASSERT_EQUAL_INT(25, levelToSend(25, 20, true));
}

void test_the_same_level_is_not_sent_again() {
  TEST_ASSERT_EQUAL_INT(NOT_SENT, levelToSend(20, 20, true));
  TEST_ASSERT_EQUAL_INT(NOT_SENT, levelToSend(45, 30, true)); // 45 kẹp về 30 = mức đang chạy
}

void test_nothing_is_sent_while_stopped() {
  TEST_ASSERT_EQUAL_INT(NOT_SENT, levelToSend(25, 20, false));
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_clamps_to_the_30_levels_of_the_module);
  RUN_TEST(test_a_new_level_while_playing_is_sent_at_once);
  RUN_TEST(test_the_same_level_is_not_sent_again);
  RUN_TEST(test_nothing_is_sent_while_stopped);
  return UNITY_END();
}
