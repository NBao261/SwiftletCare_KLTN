/**
 * AudioManager – DFPlayer Mini control for hệ thống loa ru dẫn dụ
 * Hardware: Components Guide v3.3 §10-12 (DFPlayer Mini + PAM8403 6W)
 * SRS: ENV-FR-013b, THREAT-FR-006
 */
#pragma once
#include <Arduino.h>
#include "audio/SpeakerManual.h"

namespace AudioManager {
void begin();

void play(int track);
void stop();
bool isPlaying();
// THREAT-FR-006 — DFPlayer và thẻ nhớ đã trả lời: heartbeat báo để màn kiểm tra không ghi "không lỗi" khi chưa gắn loa
bool isReady();

/**
 * Kiểm tra lịch phát cố định (mặc định 5-7h, 17-19h) và điều khiển
 * Relay IN2 (nguồn amply) + DFPlayer play/stop tương ứng.
 * Gọi định kỳ trong pidTask. Trả về true nếu loa cần nguồn amply (đang trong
 * khung giờ hoạt động, hoặc đang nghe thử). manual = relay loa đang bật/tắt tay:
 * module phát/dừng theo relay và lịch đứng ngoài tới khi hết hạn điều khiển tay.
 */
bool updateSchedule(SpeakerManual manual);

// ENV-FR-013c(c) — nghe thử ngay từ web (MQTT audio/command), bỏ qua lịch.
// CHỈ ghi cờ yêu cầu (gọi từ mqttTask, Core 0); lệnh UART tới DFPlayer vẫn do
// updateSchedule() trong pidTask gửi → không bao giờ có 2 core cùng ghi UART1.
void requestPlay(int track);
void requestStop();
} // namespace AudioManager
