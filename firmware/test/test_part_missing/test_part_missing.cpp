// Unit test bộ phận đã từng có mà nay mất (THREAT-FR-006, THREAT-FR-014) — pio test -e native
#include "system/PartMissing.h"
#include <unity.h>

static const uint32_t CONFIRM = 60000;

void setUp() {}
void tearDown() {}

void test_a_part_never_seen_is_never_missing() {
  PartMissing part;
  TEST_ASSERT_FALSE(part.update(false, false, 0, CONFIRM));
  TEST_ASSERT_FALSE(part.update(false, false, 10 * CONFIRM, CONFIRM));
}

void test_a_seen_part_silent_for_the_confirm_time_is_missing() {
  PartMissing part;
  TEST_ASSERT_FALSE(part.update(true, false, 1000, CONFIRM));
  TEST_ASSERT_FALSE(part.update(true, false, 1000 + CONFIRM - 1, CONFIRM));
  TEST_ASSERT_TRUE(part.update(true, false, 1000 + CONFIRM, CONFIRM));
}

void test_answering_again_before_the_confirm_time_starts_over() {
  PartMissing part;
  part.update(true, false, 0, CONFIRM);
  TEST_ASSERT_FALSE(part.update(true, true, 30000, CONFIRM)); // thẻ cắm lại
  TEST_ASSERT_FALSE(part.update(true, false, 40000, CONFIRM));
  TEST_ASSERT_FALSE(part.update(true, false, 40000 + CONFIRM - 1, CONFIRM));
  TEST_ASSERT_TRUE(part.update(true, false, 40000 + CONFIRM, CONFIRM));
}

void test_a_missing_part_that_answers_is_no_longer_missing() {
  PartMissing part;
  part.update(true, false, 0, CONFIRM);
  TEST_ASSERT_TRUE(part.update(true, false, CONFIRM, CONFIRM));
  TEST_ASSERT_FALSE(part.update(true, true, CONFIRM + 1000, CONFIRM));
}

void test_works_across_the_millis_wrap() {
  PartMissing part;
  part.update(true, false, 0xFFFFFFFFu - 1000, CONFIRM);
  TEST_ASSERT_TRUE(part.update(true, false, CONFIRM - 1000, CONFIRM));
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_a_part_never_seen_is_never_missing);
  RUN_TEST(test_a_seen_part_silent_for_the_confirm_time_is_missing);
  RUN_TEST(test_answering_again_before_the_confirm_time_starts_over);
  RUN_TEST(test_a_missing_part_that_answers_is_no_longer_missing);
  RUN_TEST(test_works_across_the_millis_wrap);
  return UNITY_END();
}
