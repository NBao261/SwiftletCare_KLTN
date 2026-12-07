import threading
import time
from types import SimpleNamespace

import numpy as np
import pytest

from stream_pusher import StreamPusher, mask_url


def test_mask_url_hides_password():
    assert mask_url("Error opening output rtsp://pipeline:s3cret@host:8554/cam-x") == \
        "Error opening output rtsp://***@host:8554/cam-x"
    assert mask_url("rtsps://u:p@a.b:8322/x and rtsp://c:d@e/f") == "rtsps://***@a.b:8322/x and rtsp://***@e/f"
    assert mask_url("method ANNOUNCE failed: 401 (Unauthorized)") == "method ANNOUNCE failed: 401 (Unauthorized)"


@pytest.mark.parametrize("encoder", ["libx264", "h264_nvenc"])
def test_every_encoder_sends_webrtc_playable_video(encoder):
    cmd = StreamPusher("rtsp://pipeline:x@127.0.0.1:1/cam-x", 64, 36, 25, "100k", encoder)._cmd
    assert cmd[cmd.index("-c:v") + 1] == encoder
    assert cmd[cmd.index("-profile:v") + 1] == "baseline"
    assert cmd[cmd.index("-pix_fmt", cmd.index("-an")) + 1] == "yuv420p"


def test_frame_times_follow_the_wall_clock():
    # Vòng đẩy chậm hơn fps: giờ theo số khung sẽ chậm dần so với giờ thật, MediaMTX cắt bản ghi mỗi vài phút
    cmd = StreamPusher("rtsp://pipeline:x@127.0.0.1:1/cam-x", 64, 36, 25, "100k")._cmd
    source = cmd.index("-i")
    assert cmd[cmd.index("-use_wallclock_as_timestamps") + 1] == "1" and cmd.index("-use_wallclock_as_timestamps") < source
    assert "-r" not in cmd[:source]
    assert cmd[cmd.index("-r") + 1] == "25" and cmd.index("-r") > source


def test_unknown_encoder_is_refused_at_start():
    with pytest.raises(ValueError):
        StreamPusher("rtsp://pipeline:x@127.0.0.1:1/cam-x", 64, 36, 25, "100k", "nvenc")


def test_hung_ffmpeg_is_killed_and_started_again():
    started = []

    def hung_ffmpeg():                              # còn sống nhưng không đọc: lệnh ghi chỉ trả về khi bị tắt
        killed = threading.Event()

        def write(_):
            killed.wait()
            raise BrokenPipeError

        started.append(killed)
        return SimpleNamespace(stdin=SimpleNamespace(write=write), kill=killed.set, wait=lambda: 0)

    p = StreamPusher("rtsp://pipeline:x@127.0.0.1:1/cam-x", 64, 36, 30, "100k", stall_sec=0.2)
    p._start = hung_ffmpeg
    p.start()
    deadline = time.time() + 5
    while len(started) < 2 and time.time() < deadline:
        p.update(np.zeros((36, 64, 3), dtype=np.uint8))
        time.sleep(0.05)
    assert started[0].is_set()
    assert len(started) >= 2


def test_pusher_survives_missing_ffmpeg_and_never_blocks_update():
    p = StreamPusher("rtsp://pipeline:x@127.0.0.1:1/cam-x", 64, 36, 30, "100k")
    p._cmd = ["__no_such_ffmpeg__"]                 # Popen ném FileNotFoundError ở mỗi lần thử
    p.start()
    t0 = time.time()
    for _ in range(50):
        p.update(np.zeros((72, 128, 3), dtype=np.uint8))
    assert time.time() - t0 < 0.5                    # luồng đếm không bao giờ phải chờ việc đẩy video
    time.sleep(0.3)
    assert p.is_alive()                              # lỗi chỉ làm thử lại, không giết luồng đẩy
