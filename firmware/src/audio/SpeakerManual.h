#pragma once
// Relay loa ru bật/tắt tay thì DFPlayer phát/dừng theo (ENV-FR-013b, ENV-FR-016) — plain C++,
// test native `test_speaker_manual`. Trước 2.4.8 bật tay chỉ cấp nguồn amply, module không phát.

enum class SpeakerManual { None, On, Off }; // None = relay loa đang tự động

enum class SpeakerManualAction {
  Keep,   // không gửi gì cho module
  Play,   // phát lặp bài đang chọn
  Stop,   // dừng phát
  Resume, // vừa hết điều khiển tay: dừng bài phát tay, để lịch quyết định lại ngay chu kỳ này
};

inline SpeakerManualAction speakerManualAction(SpeakerManual now, SpeakerManual before, bool playing) {
  if (now == SpeakerManual::On) return playing ? SpeakerManualAction::Keep : SpeakerManualAction::Play;
  if (now == SpeakerManual::Off) return playing ? SpeakerManualAction::Stop : SpeakerManualAction::Keep;
  return before != SpeakerManual::None ? SpeakerManualAction::Resume : SpeakerManualAction::Keep;
}
