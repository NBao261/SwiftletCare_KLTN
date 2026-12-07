"""Đẩy frame đã vẽ khung lên MediaMTX bằng ffmpeg ở luồng riêng: mạng chậm không làm chậm việc đếm."""
import re
import subprocess
import threading
import time
from typing import IO, Optional

import cv2
import numpy as np
from loguru import logger

RETRY_MAX_SEC = 30

# Cả hai đều baseline, không B-frame: WebRTC bắt buộc. h264_nvenc nén trên GPU NVIDIA, nhường CPU cho việc đếm
ENCODERS = {
    "libx264": ["-c:v", "libx264", "-profile:v", "baseline", "-preset", "ultrafast", "-tune", "zerolatency"],
    "h264_nvenc": ["-c:v", "h264_nvenc", "-profile:v", "baseline", "-preset", "p1", "-tune", "ull", "-bf", "0"],
}


def mask_url(text: str) -> str:
    """URL đẩy video chứa mật khẩu dịch vụ: không bao giờ để nó lọt vào log."""
    return re.sub(r"(\w+://)[^/@\s]*@", r"\1***@", text)


class StreamPusher(threading.Thread):
    def __init__(self, url: str, width: int, height: int, fps: int, bitrate: str, encoder: str = "libx264",
                 stall_sec: float = 10):
        super().__init__(daemon=True)
        if encoder not in ENCODERS:
            raise ValueError(f"STREAM_ENCODER phải là một trong {', '.join(ENCODERS)}, không phải {encoder!r}")
        self._size, self._fps, self._stall_sec = (width, height), fps, stall_sec
        self._frame: Optional[np.ndarray] = None
        self._lock = threading.Lock()
        self._writing: Optional[tuple] = None         # (tiến trình ffmpeg, lúc bắt đầu) của khung đang ghi dở
        # Giờ của khung theo đồng hồ thật, ra đều fps khung (thêm/bớt khung): vòng đẩy chậm hơn fps một chút thì
        # giờ trong luồng vẫn khớp giờ thật, MediaMTX không cắt bản ghi vì lệch giờ (VISION-FR-021)
        self._cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "error",
            "-use_wallclock_as_timestamps", "1",
            "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{width}x{height}", "-i", "-",
            "-an", "-r", str(fps), *ENCODERS[encoder],
            "-pix_fmt", "yuv420p", "-g", str(fps * 2),
            "-b:v", bitrate, "-maxrate", bitrate, "-bufsize", bitrate,
            "-f", "rtsp", "-rtsp_transport", "tcp", url,
        ]

    def update(self, frame: np.ndarray) -> None:
        with self._lock:
            self._frame = frame
            # Xét và nhận việc tắt trong cùng khoá: lệnh ghi vừa xong thì không tắt nhầm ffmpeg đang khoẻ
            writing = self._writing
            stalled = writing is not None and time.time() - writing[1] > self._stall_sec
            if stalled:
                self._writing = None
        # Nối đúng lúc máy chủ video chưa sẵn sàng, ffmpeg đứng mãi mà không thoát: lệnh ghi bị chặn, không có
        # lỗi nào để thử lại. Luồng đếm vẫn chạy nên nó tắt hộ; lệnh ghi lỗi và luồng đẩy bật ffmpeg mới
        if stalled:
            logger.warning(f"ffmpeg không nhận khung quá {self._stall_sec:g} giây, tắt để nối lại")
            writing[0].kill()

    def _set_writing(self, writing: Optional[tuple]) -> None:
        with self._lock:
            self._writing = writing

    @staticmethod
    def _drain(stream: IO[bytes]) -> None:
        """Đọc hết stderr của ffmpeg (để pipe không đầy làm ffmpeg đứng) và ghi log đã che mật khẩu."""
        for line in iter(stream.readline, b""):
            logger.warning(f"ffmpeg: {mask_url(line.decode(errors='replace').strip())}")

    def _start(self) -> subprocess.Popen:
        proc = subprocess.Popen(self._cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        threading.Thread(target=self._drain, args=(proc.stderr,), daemon=True).start()
        return proc

    def run(self) -> None:
        proc: Optional[subprocess.Popen] = None
        interval, delay = 1 / self._fps, 1
        while True:
            t0 = time.time()
            with self._lock:
                frame = self._frame
            if frame is not None:
                try:
                    if proc is None:
                        proc, started = self._start(), time.time()
                    raw = cv2.resize(frame, self._size).tobytes()
                    self._set_writing((proc, time.time()))
                    proc.stdin.write(raw)
                    self._set_writing(None)
                    if time.time() - started > RETRY_MAX_SEC:
                        delay = 1                    # đã đẩy ổn định một lúc: lần rớt sau thử lại nhanh
                except OSError as err:               # ffmpeg thoát (bị từ chối 401, máy chủ video sập, mất mạng) hoặc không có ffmpeg
                    reason = "không tìm thấy ffmpeg" if isinstance(err, FileNotFoundError) else "ffmpeg đã dừng"
                    logger.warning(f"Không đẩy được video lên máy chủ video ({reason}), thử lại sau {delay} giây")
                    self._set_writing(None)
                    if proc is not None:
                        proc.kill()
                        proc.wait()
                    proc = None
                    time.sleep(delay)
                    delay = min(delay * 2, RETRY_MAX_SEC)
                    continue
            time.sleep(max(0.0, interval - (time.time() - t0)))
