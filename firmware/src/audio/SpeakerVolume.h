#pragma once
// Âm lượng DFPlayer Mini (ENV-FR-013c) — plain C++, test native `test_speaker_volume`.
// Mức 0–30 là giới hạn của chính module, không phải tham số chọn tay.

namespace SpeakerVolume {

constexpr int MIN_LEVEL = 0;
constexpr int MAX_LEVEL = 30;
constexpr int NOT_SENT = -1; // chưa gửi mức nào cho module

inline int clampLevel(int level) {
  return level < MIN_LEVEL ? MIN_LEVEL : (level > MAX_LEVEL ? MAX_LEVEL : level);
}

// Mức cần gửi cho module đang phát khi cấu hình đổi giữa chừng; NOT_SENT = không cần gửi.
// Lúc không phát thì để lần phát sau tự đặt mức, khỏi gửi lệnh thừa qua UART.
inline int levelToSend(int wanted, int sent, bool playing) {
  int level = clampLevel(wanted);
  return playing && level != sent ? level : NOT_SENT;
}

} // namespace SpeakerVolume
