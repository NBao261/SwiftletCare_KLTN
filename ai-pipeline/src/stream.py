"""Pipeline đếm chim. Chạy: python src/stream.py [--source clip.mp4 --session EVENING_ENTRY --no-mqtt]"""
import argparse
import json
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Iterator, List, Mapping, Optional, Sequence, Tuple, Union

import cv2
import numpy as np
import paho.mqtt.client as mqtt
import yaml
from dotenv import load_dotenv
from loguru import logger

from camera_source import CameraSource, probe_camera
from counting import SESSION_TYPES, BucketClock, MultiRingCounter, Ring, current_session
from inference import InferenceEngine
from mjpeg_server import MjpegServer
from pipeline import FramePipeline, draw, track_ids
from remote_config import RingStore, ScheduleStore, start_listener
from stream_pusher import StreamPusher

CONFIG = Path(__file__).resolve().parents[1] / "config" / "config.yaml"
STATE_FILE = Path("state.json")
RECONNECT_MAX_SEC = 30
STALL_TIMEOUT_MS = 10_000   # luồng đứng hình quá lâu thì nối lại (mặc định của OpenCV là 30 giây)
# Đông chim thì hình camera nặng gấp đôi (4,8 → 10 Mbit/s, clip 26/10): đường truyền không chở kịp thì camera
# gửi thiếu frame dù máy xử lý dư. Xét mỗi 5 giây; dưới 80 % số frame của camera là thiếu. Chọn tay.
RECEIVE_CHECK_SEC = 5
RECEIVE_WARN_RATIO = 0.8


def receiving_short(received: int, seconds: float, camera_fps: float) -> bool:
    return received / seconds < RECEIVE_WARN_RATIO * camera_fps


def apply_env_overrides(cfg: dict, env: Mapping[str, str]) -> dict:
    """MQTT_BROKER/MQTT_PORT/MQTT_TLS written by tools/setup_node.py win over config.yaml (the staging broker)."""
    mqtt_cfg = cfg["mqtt"]
    if env.get("MQTT_BROKER"):
        mqtt_cfg["broker"] = env["MQTT_BROKER"]
    if env.get("MQTT_PORT"):
        mqtt_cfg["port"] = int(env["MQTT_PORT"])
    if env.get("MQTT_TLS"):
        mqtt_cfg["tls"] = env["MQTT_TLS"].strip().lower() in ("1", "true", "yes")
    return cfg


def load_config(path: Path = CONFIG) -> dict:
    return yaml.safe_load(Path(path).read_text(encoding="utf-8-sig"))


def make_engine(cfg: dict, model_path: Optional[str] = None) -> InferenceEngine:
    m = cfg["model"]
    return InferenceEngine(model_path or m["path"], m["input_size"], m["confidence_threshold"],
                           m["nms_iou_threshold"], m["classes"], m["providers"])


def default_rings(cfg: dict) -> List[Ring]:
    return [(cfg["tracking"]["ring"], cfg["tracking"]["into_ring_is_exit"])]


def rings_changed(old: Sequence[Ring], new: Sequence[Ring]) -> bool:
    """Backend gửi lại config mỗi lần nối lại hay đổi lịch; vòng y nguyên thì giữ các vết đang theo dõi."""
    key = lambda rings: [([tuple(map(float, p)) for p in points], exit_) for points, exit_ in rings]  # noqa: E731
    return key(old) != key(new)


def make_counter(cfg: dict, width: int, height: int, rings: Optional[Sequence[Ring]] = None,
                 base: Tuple[int, int] = (0, 0), counts: Optional[Callable[[int], bool]] = None) -> MultiRingCounter:
    """rings từ backend (1–4 vòng); None = vòng trong config.yaml. counts = FramePipeline.is_confirmed.
    counts và count_max_side_px chỉ dùng ở mode motion: mode yolo đếm như cũ."""
    t = cfg["tracking"]
    motion = t.get("mode", "yolo") == "motion"
    return MultiRingCounter(rings or default_rings(cfg), width, height, *base, lost_frames=t["lost_track_buffer"],
                            extrapolate_frames=t["extrapolate_frames"], min_speed_px=t["extrapolate_min_speed_px"],
                            once_per_track=t.get("count_once_per_track", False),
                            counts=counts if motion else None,
                            max_side_px=t.get("count_max_side_px") if motion else None,
                            stitch_px=t.get("count_stitch_px", 0) if motion else 0,
                            stitch_frames=t.get("count_stitch_frames", 0) if motion else 0)


class FrameGrabber(threading.Thread):
    """Đọc RTSP liên tục, chỉ giữ frame mới nhất để hình không trễ dần."""

    def __init__(self, source: CameraSource, camera_fps: float, probe_timeout_sec: float):
        super().__init__(daemon=True)
        self.source, self.frame, self.seq = source, None, 0
        self.camera_fps = camera_fps
        self.probe_timeout_sec = probe_timeout_sec
        self.lock = threading.Lock()

    def run(self) -> None:
        os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")
        delay = 1
        while True:
            url = self.source.url()
            self.source.changed.clear()
            if not url:                          # Farm Owner chưa nhập địa chỉ camera trên web
                self.source.status = "NO_SOURCE"
                self.source.changed.wait(RECONNECT_MAX_SEC)
                continue
            cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG, [
                cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, STALL_TIMEOUT_MS, cv2.CAP_PROP_READ_TIMEOUT_MSEC, STALL_TIMEOUT_MS])
            window_start, received, short = time.time(), 0, False
            while not self.source.changed.is_set():
                ok, frame = cap.read()
                if not ok:
                    break
                delay = 1
                self.source.status = "OK"
                with self.lock:
                    self.frame, self.seq = frame, self.seq + 1
                received += 1
                elapsed = time.time() - window_start
                if elapsed >= RECEIVE_CHECK_SEC:
                    now_short = receiving_short(received, elapsed, self.camera_fps)
                    # Chỉ ghi lúc bắt đầu và lúc hết thiếu: đường truyền yếu có thể kéo dài cả phiên
                    if now_short and not short:
                        logger.warning(f"Camera chỉ gửi tới {received / elapsed:.1f} frame/giây (camera chạy "
                                       f"{self.camera_fps:g}): đường truyền từ camera không chở kịp")
                    elif short and not now_short:
                        logger.info(f"Camera gửi đủ frame trở lại ({received / elapsed:.1f} frame/giây)")
                    window_start, received, short = time.time(), 0, now_short
            cap.release()
            if self.source.changed.is_set():     # địa chỉ mới từ web: mở lại ngay
                logger.info("Địa chỉ camera đã đổi, mở lại luồng")
                continue
            # Hỏi camera để biết vì sao (sai mật khẩu hay không tới được); không ghi URL vì có mật khẩu
            self.source.status = probe_camera(url, self.probe_timeout_sec)
            logger.warning(f"Mất luồng camera ({self.source.status}), kết nối lại sau {delay} giây")
            self.source.changed.wait(delay)
            delay = min(delay * 2, RECONNECT_MAX_SEC)


def frames(source: Union[str, CameraSource], live: bool, realtime: bool = False, camera_fps: float = 25,
           probe_timeout_sec: float = 10) -> Iterator[np.ndarray]:
    """Live: luôn trả frame mới nhất. File: trả đủ từng frame (để đo độ chính xác)."""
    if not live:
        assert isinstance(source, str)
        cap = cv2.VideoCapture(source)
        if not cap.isOpened():
            raise SystemExit(f"Không mở được {source}")
        interval, next_t = 1 / (cap.get(cv2.CAP_PROP_FPS) or 25), time.time()
        while True:
            ok, frame = cap.read()
            if not ok:
                return
            yield frame
            if realtime:
                next_t += interval
                time.sleep(max(0.0, next_t - time.time()))
    camera = source if isinstance(source, CameraSource) else CameraSource(fixed_url=source)
    grabber = FrameGrabber(camera, camera_fps, probe_timeout_sec)
    grabber.start()
    last = 0
    while True:
        with grabber.lock:
            frame, seq = grabber.frame, grabber.seq
        if frame is None or seq == last:
            time.sleep(0.002)
            continue
        last = seq
        yield frame


def load_state(session: str, today: str, path: Path = STATE_FILE) -> Tuple[int, int]:
    """Số đã đếm của đúng phiên + ngày, để khởi động lại giữa phiên không mất số."""
    try:
        s = json.loads(path.read_text(encoding="utf-8"))
        if s["session"] == session and s["date"] == today:
            return int(s["entry"]), int(s["exit"])
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return 0, 0


def load_day_counts(today: str, path: Path = STATE_FILE) -> Tuple[int, int]:
    """Số chim vào, ra qua vòng đã đếm trong ngày, để khởi động lại không đếm lại từ 0."""
    try:
        s = json.loads(path.read_text(encoding="utf-8"))
        if s["date"] == today:
            return int(s.get("day_entry", 0)), int(s.get("day_exit", 0))
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return 0, 0


def save_state(session: Optional[str], today: str, counter: MultiRingCounter, path: Path = STATE_FILE,
               day: Tuple[int, int] = (0, 0)) -> None:
    path.write_text(json.dumps({"session": session, "date": today, "entry": counter.entry_count,
                                "exit": counter.exit_count, "day_entry": day[0], "day_exit": day[1]}),
                    encoding="utf-8")


def topic_base(env) -> str:
    """Mỗi thiết bị một cây topic, nhà yến của camera do backend giữ."""
    return f"swiftletcare/dev/{env['CAMERA_DEVICE_ID']}"


class Publisher:
    """Payload theo BirdCountPayload của backend (backend/src/types/domain.types.ts)."""

    def __init__(self, cfg: dict, model_version: str, default_rings: Sequence[Ring] = ()):
        self.device_id = os.environ["CAMERA_DEVICE_ID"]
        self.model_version = model_version
        # web hiện vòng mặc định như một vòng thường để xoá hoặc vẽ lại
        self.default_rings = [{"points": [list(p) for p in points], "into_ring_is_exit": exit_}
                              for points, exit_ in default_rings]
        base = topic_base(os.environ)
        self.topic_count = f"{base}/vision/bird-count"
        self.topic_heartbeat = f"{base}/heartbeat"
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=self.device_id)
        if cfg.get("tls"):                       # cloud: chứng chỉ Let's Encrypt, dùng CA có sẵn của hệ điều hành
            self.client.tls_set()
        self.client.username_pw_set(self.device_id, os.environ["MQTT_PASSWORD"])   # tài khoản riêng của thiết bị
        self.client.on_connect = lambda *a: logger.info(f"MQTT đã nối {cfg['broker']}:{cfg['port']}")
        self.client.on_disconnect = lambda *a: logger.warning("MQTT mất kết nối, tự nối lại")
        self.client.connect_async(cfg["broker"], cfg["port"])   # tự kết nối lại khi rớt
        self.client.loop_start()

    def bird_count(self, session: str, counter: MultiRingCounter, conf_avg: float, final: bool = False) -> None:
        self.client.publish(self.topic_count, json.dumps({
            "deviceId": self.device_id,
            "session_type": session,
            "entry_count": counter.entry_count,
            "exit_count": counter.exit_count,
            "confidence_avg": round(conf_avg, 3),
            "final": final,                      # true = phiên vừa kết thúc
            "timestamp": int(time.time() * 1000),
        }), qos=1)

    def bucket(self, start_ts: float, minutes: int, entry: int, exit_: int) -> None:
        """Số chim qua vòng đếm trong một khoảng thời gian, gửi cả ngoài phiên."""
        self.client.publish(self.topic_count, json.dumps({
            "deviceId": self.device_id, "kind": "BUCKET",
            "bucket_start": int(start_ts * 1000), "bucket_minutes": minutes,
            "entry_count": entry, "exit_count": exit_,
            "timestamp": int(time.time() * 1000),
        }), qos=1)

    def heartbeat(self, fps: float, camera_status: Optional[str]) -> None:
        payload = {"deviceId": self.device_id, "modelVersion": self.model_version, "fps": round(fps, 1),
                   "defaultRings": self.default_rings}
        if camera_status:
            payload["cameraStatus"] = camera_status
        self.client.publish(self.topic_heartbeat, json.dumps(payload), qos=0)

    def start_heartbeats(self, interval_sec: float, state: Callable[[], Tuple[float, Optional[str]]]) -> None:
        """Gửi heartbeat theo nhịp riêng, không theo khung hình: camera hỏng thì vòng xử lý đứng nhưng heartbeat vẫn đi."""
        def loop() -> None:
            while True:
                fps, camera_status = state()
                self.heartbeat(fps, camera_status)
                time.sleep(interval_sec)
        threading.Thread(target=loop, daemon=True).start()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=str(CONFIG))
    ap.add_argument("--source", help="ghi đè nguồn hình (file hoặc rtsp://)")
    ap.add_argument("--session", choices=SESSION_TYPES, help="ép phiên khi chạy trên clip")
    ap.add_argument("--realtime", action="store_true", help="phát file đúng tốc độ thật (camera demo)")
    ap.add_argument("--no-mqtt", action="store_true")
    args = ap.parse_args()

    load_dotenv()
    cfg = apply_env_overrides(load_config(Path(args.config)), os.environ)
    logger.add(cfg["logging"]["file"], rotation=cfg["logging"]["rotation"])

    # Nguồn hình: --source hoặc CAMERA_RTSP_URL (máy dev, clip) thắng; còn lại lấy địa chỉ Farm Owner nhập trên web
    device_id = os.environ.get("CAMERA_DEVICE_ID", "")
    fixed = args.source or os.getenv("CAMERA_RTSP_URL")
    api_base = os.getenv("API_BASE_URL")
    camera: Optional[CameraSource] = None
    if fixed or not (api_base and device_id):
        source = fixed or cfg["camera"]["source"]
        live = str(source).startswith(("rtsp://", "rtsps://", "http://", "https://"))
        if live:
            camera = CameraSource(fixed_url=source)
    else:
        source, live = "camera do Farm Owner nhập trên web", True
        camera = CameraSource(api_base=api_base, device_id=device_id, secret=os.environ.get("MQTT_PASSWORD", ""),
                              retry_sec=cfg["camera"]["source_retry_sec"])
        camera.start()
    m, s = cfg["model"], cfg["sessions"]
    tz = timezone(timedelta(hours=s["utc_offset_hours"]))

    engine = make_engine(cfg)
    server = MjpegServer(cfg["stream"]["host"], cfg["stream"]["port"], cfg["stream"]["jpeg_quality"])
    pub = None if args.no_mqtt else Publisher(cfg["mqtt"], m["version"], default_rings(cfg))
    pusher = None
    if os.getenv("STREAM_PUSH_URL"):                          # có máy chủ video (MediaMTX): đẩy hình đã vẽ khung
        p = cfg["push"]
        pusher = StreamPusher(os.environ["STREAM_PUSH_URL"], p["width"], p["height"], p["fps"], p["bitrate"],
                              os.getenv("STREAM_ENCODER") or "libx264", p["stall_sec"])
        pusher.start()
    logger.info(f"Nguồn: {'camera RTSP' if live else source} | xem http://{cfg['stream']['host']}:{cfg['stream']['port']}/stream"
                f" | đẩy lên máy chủ video: {'có' if pusher else 'không'}")

    # Vòng vẽ trên web thắng vòng trong config.yaml và đổi được khi đang chạy
    ring_store = RingStore(Path(cfg["tracking"]["ring_override_file"]), device_id)
    drawn_rings: Optional[List[Ring]] = ring_store.load()
    show_rings = bool(cfg.get("overlay", {}).get("show_rings", False))   # mặc định: người xem không thấy vòng đếm
    # Khung phiên của ngày theo lịch đếm của nhà; ngày backend chưa gửi thì dùng config.yaml
    schedule = ScheduleStore(Path(s["windows_override_file"]), device_id)
    schedule.load()
    if not args.no_mqtt and device_id:
        start_listener(cfg["mqtt"], [ring_store, schedule] + ([camera] if camera and camera.managed else []), device_id)

    pipe: Optional[FramePipeline] = None
    session: Optional[str] = None
    counter: Optional[MultiRingCounter] = None
    day_counter: Optional[MultiRingCounter] = None  # đếm liên tục, làm nguồn cho số đếm 5 phút
    day_date, day_base, day_mark = "", (0, 0), (0, 0)   # (vào, ra) trong ngày = day_base + số đếm từ mốc day_mark
    buckets = BucketClock(cfg["mqtt"]["bucket_minutes"], time.time())
    started = False
    conf_sum, conf_n = 0.0, 0
    last_pub, last_log = 0.0, time.time()      # last_pub = 0: số đếm ngay ở frame đầu
    n_frames, fps = 0, 0.0
    if pub:
        # fps 0 khi camera không cho hình: backend không xét số khung hình lúc đó
        pub.start_heartbeats(cfg["mqtt"]["publish_interval_sec"], lambda: (
            fps if not camera or camera.status == "OK" else 0.0, camera.status if camera else None))

    for frame in frames(camera if camera else source, live, args.realtime, cfg["camera"]["fps"],
                        cfg["camera"]["probe_timeout_sec"]):
        h, w = frame.shape[:2]
        if pipe is None:
            pipe = FramePipeline(cfg, engine, w, h)
        new_rings = ring_store.take_update()
        if new_rings is not None:                 # [] = vòng đã xoá trên web, về vòng trong config.yaml
            old_rings = drawn_rings or default_rings(cfg)
            drawn_rings = new_rings or None
            if rings_changed(old_rings, drawn_rings or default_rings(cfg)):
                for c in (counter, day_counter):
                    if c is not None:
                        c.set_rings(drawn_rings or default_rings(cfg))

        now_vn = datetime.now(tz)
        today = now_vn.strftime("%Y-%m-%d")
        now_session = args.session or current_session(schedule.windows_on(today, s["windows"]), now_vn)
        if not started or now_session != session:            # bắt đầu hoặc đổi phiên
            if pub and session:
                pub.bird_count(session, counter, conf_sum / max(conf_n, 1), final=True)
            session, started = now_session, True
            base = load_state(session, today) if session and live else (0, 0)
            counter = make_counter(cfg, w, h, drawn_rings, base, pipe.is_confirmed)
            if day_counter is None:
                day_counter = make_counter(cfg, w, h, drawn_rings, counts=pipe.is_confirmed)
            conf_sum, conf_n = 0.0, 0
            logger.info(f"Phiên: {session or 'ngoài phiên'} (đã đếm trước đó: vào {base[0]}, ra {base[1]})")
        # một vết qua hai vòng chỉ tính một lần, theo chiều của phiên (cả số 5 phút lấy từ day_counter)
        counter.session = day_counter.session = session

        tracks, frame_conf, frame_dets = pipe.track(frame)
        conf_sum, conf_n = conf_sum + frame_conf, conf_n + frame_dets
        ids = track_ids(tracks)
        counter.update(ids, tracks.xyxy)
        day_counter.update(ids, tracks.xyxy)
        day_now = (day_counter.entry_count, day_counter.exit_count)
        if today != day_date:                     # khởi động hoặc qua nửa đêm
            day_date, day_base, day_mark = today, load_day_counts(today) if live else (0, 0), day_now
        day = (day_base[0] + day_now[0] - day_mark[0], day_base[1] + day_now[1] - day_mark[1])

        # pipe.shown: vết chuyển động trễ 1 frame, vẽ lên đúng frame của chúng; chỉ vẽ vết được đếm
        annotated = draw(pipe.shown.copy(), pipe.counted(tracks), day_counter, day, show_rings) \
            if server.watching_boxes or pusher else None
        server.publish(annotated, frame)
        if pusher:
            pusher.update(annotated)

        n_frames += 1
        now = time.time()
        if now - last_log >= 5:
            fps = n_frames / (now - last_log)
            logger.info(f"{fps:.1f} FPS | track {len(tracks)} | vào {counter.entry_count} ra {counter.exit_count}"
                        f" | không rõ chiều {counter.ambiguous}")
            n_frames, last_log = 0, now
        if now - last_pub >= cfg["mqtt"]["publish_interval_sec"]:
            last_pub = now
            if pub and session:
                pub.bird_count(session, counter, conf_sum / max(conf_n, 1))
            if live:
                save_state(session, today, counter, day=day)
        if live:
            done = buckets.roll(now, (day_counter.entry_count, day_counter.exit_count))
            if done and pub:
                pub.bucket(done[0], cfg["mqtt"]["bucket_minutes"], done[1], done[2])

    # chỉ tới đây khi chạy trên file
    if counter is None:
        raise SystemExit(f"{source} không có frame nào")
    logger.info(f"KẾT QUẢ {source}: vào {counter.entry_count} | ra {counter.exit_count} | không rõ chiều {counter.ambiguous}")
    if pub and session:
        pub.bird_count(session, counter, conf_sum / max(conf_n, 1), final=True)
        time.sleep(1)                                        # chờ gửi xong tin cuối


if __name__ == "__main__":
    main()
