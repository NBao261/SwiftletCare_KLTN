#include "AlertQueue.h"
#include <string.h>

void copyUtf8(char *dst, unsigned size, const char *src) {
  if (size == 0) return;
  unsigned length = strlen(src);
  if (length >= size) {
    length = size - 1;
    // Byte nối tiếp có dạng 10xxxxxx: lùi về byte đầu của chữ rồi bỏ cả chữ đó
    while (length > 0 && (static_cast<unsigned char>(src[length]) & 0xC0) == 0x80) length--;
  }
  memcpy(dst, src, length);
  dst[length] = '\0';
}

bool AlertQueue::push(const QueuedAlert &alert) {
  // ACTUATOR_FAULT của bơm và của quạt là hai sự cố khác nhau: cùng loại nhưng khác tải thì vẫn xếp hàng
  for (uint8_t i = 0; i < count; i++)
    if (strcmp(entries[i].alert.type, alert.type) == 0 && strcmp(entries[i].alert.load, alert.load) == 0) return true;
  if (count == ALERT_QUEUE_SIZE) return false;
  entries[count].alert = alert;
  entries[count].msgId = 0;
  count++;
  return true;
}

int AlertQueue::nextUnsent() const {
  for (uint8_t i = 0; i < count; i++)
    if (entries[i].msgId == 0) return i;
  return -1;
}

void AlertQueue::markSent(int index, int msgId) { entries[index].msgId = msgId; }

bool AlertQueue::ack(int msgId) {
  for (uint8_t i = 0; i < count; i++) {
    if (entries[i].msgId != msgId) continue;
    for (uint8_t j = i; j + 1 < count; j++) entries[j] = entries[j + 1];
    count--;
    return true;
  }
  return false;
}

void AlertQueue::resetSent() {
  for (uint8_t i = 0; i < count; i++) entries[i].msgId = 0;
}
