// Unit test relay loa ru bật/tắt tay thì DFPlayer phát/dừng theo (ENV-FR-013b, ENV-FR-016) — pio test -e native
#include "audio/SpeakerManual.h"
#include <unity.h>

#define ASSERT_ACTION(expected, now, before, playing) \
  TEST_ASSERT_EQUAL_INT((int)(expected), (int)speakerManualAction(now, before, playing))

void setUp() {}
void tearDown() {}

void test_manual_on_starts_playback_once() {
  ASSERT_ACTION(SpeakerManualAction::Play, SpeakerManual::On, SpeakerManual::None, false);
  ASSERT_ACTION(SpeakerManualAction::Keep, SpeakerManual::On, SpeakerManual::On, true);
}

void test_manual_on_restarts_a_module_that_stopped() {
  // vd thẻ vừa cắm lại: module sẵn sàng nhưng chưa phát
  ASSERT_ACTION(SpeakerManualAction::Play, SpeakerManual::On, SpeakerManual::On, false);
}

void test_manual_off_stops_scheduled_playback() {
  ASSERT_ACTION(SpeakerManualAction::Stop, SpeakerManual::Off, SpeakerManual::None, true);
  ASSERT_ACTION(SpeakerManualAction::Keep, SpeakerManual::Off, SpeakerManual::Off, false);
}

void test_override_end_hands_back_to_the_schedule() {
  ASSERT_ACTION(SpeakerManualAction::Resume, SpeakerManual::None, SpeakerManual::On, true);
  ASSERT_ACTION(SpeakerManualAction::Resume, SpeakerManual::None, SpeakerManual::Off, false);
}

void test_automatic_mode_leaves_the_schedule_alone() {
  ASSERT_ACTION(SpeakerManualAction::Keep, SpeakerManual::None, SpeakerManual::None, true);
  ASSERT_ACTION(SpeakerManualAction::Keep, SpeakerManual::None, SpeakerManual::None, false);
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_manual_on_starts_playback_once);
  RUN_TEST(test_manual_on_restarts_a_module_that_stopped);
  RUN_TEST(test_manual_off_stops_scheduled_playback);
  RUN_TEST(test_override_end_hands_back_to_the_schedule);
  RUN_TEST(test_automatic_mode_leaves_the_schedule_alone);
  return UNITY_END();
}
