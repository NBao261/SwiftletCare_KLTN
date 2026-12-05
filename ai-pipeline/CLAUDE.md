# ai-pipeline/CLAUDE.md

Rules and map for `ai-pipeline/` (Python: OpenCV motion tracking confirmed by YOLOv8n or YOLO11n on ONNX Runtime, YOLO + ByteTrack as a fallback mode, bird in/out counting; the model is chosen in plan §7.9, YOLO26n is not trained). This file wins over the root `CLAUDE.md` for pipeline code; `/review-pr` judges pipeline changes by it together with `ai-pipeline/README.md`. Rule tags: **[Bắt buộc]** = blocking (review requests changes), **[Nên]** = advisory. Only lines a PR adds or changes are judged; "Known debt" lists what is already out of line.

## Where the pipeline stands

- **Design source:** `docs/bird-counting-plan.md` is the implementation plan (architecture, config, MQTT payloads, training, accuracy measurement, backend and frontend work). Requirements: Report 3 §3.8 (VISION-FR) and §8 (out of scope) in `docs/reports/report3-srs.md`; design: Report 4 §5.2 and D5/D6 (`docs/reports/report4-sdd.md`). When the plan and this file disagree on *what to build*, the plan wins; this file wins on *how code must be written and checked*.
- **Scope (Report 3 §1.2, §8):** one class, `swiftlet`. Predator detection is removed. The AI node is the team's spare desktop PC at a member's home (Report 4 D5, §11), **not** a Raspberry Pi: it pulls the camera's RTSP feed over the Internet (TCP, through the port forwarded on the house modem's static IP), reaches the staging VPS over MQTT TLS 8883 and pushes the annotated stream to MediaMTX over RTSPS. It is set up with a one-time setup code from the stock screen (`tools/setup_node.py` → `POST /agent/enroll`), which writes its identity into `.env`. The camera address and password are entered by the Farm Owner on the web (FARM-FR-004b); the node fetches them from `GET /agent/camera-source` at start and whenever the retained `config` carries a new `camera_source_version`, keeps them in memory only, and reports `cameraStatus` in its heartbeat (`src/camera_source.py`). `CAMERA_RTSP_URL` in `.env` still wins, for clips and development. Throughput (NFR-04) is measured on that PC. An annotated live stream (boxes drawn on the frame, viewed over WebRTC via MediaMTX) and a counting-accuracy report split by lighting (VISION-FR-014/016) are required.
- **Sessions per Report 3:** the backend computes a session as the sum of the 5-minute counts inside the windows in force that day — the house's seasonal profile or a temporary window set by the Domain Expert, else the defaults of BR-13 (VISION-FR-008, 019, 020). The 5-minute bucket messages are therefore the output the return rate depends on; the session windows in `config.yaml` are only the defaults. The backend side of this is not built yet (`docs/reports/project-tracking.md` §6 G-12).
- **State:** runs on recorded clips and on the real camera (VIGI C320I, 25 fps) with the self-trained swiftlet model v2 (`models/yolov8n_swiftlet_v2.onnx`, one class `0: swiftlet`, 03/12/2026; v3 tied it on the test split with more false boxes on bright spots); not deployed. The temporary COCO `yolo26n` found no swiftlet in the IR frames. `stream.py` tracks every moving object over the whole frame (`tracking.mode: motion`: 3-frame difference + MOG2 → linker on predicted position → YOLO confirms a track once → ring count, Report 3 VISION-FR-004; `yolo` = 2 tiles → YOLO → ByteTrack on every frame), not yet checked against hand counts; publishes session counts, 5-minute buckets and heartbeats over MQTT, serves an MJPEG preview and pushes the annotated stream to MediaMTX. Weights are never committed (`models/` is git-ignored). The backend side is ready: `mqtt/handlers/birdCount.handler.ts` → `services/birdCount.service.ts` stores session records and 5-minute buckets and raises `LOW_RETURN_RATE`, and the AI node's heartbeat and `EDGE_AI_DEGRADED` are handled.

## Commands

```bash
cd ai-pipeline
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python src/stream.py                                   # live: CAMERA_RTSP_URL from .env; preview http://127.0.0.1:8090/stream
python src/stream.py --source <clip> --session EVENING_ENTRY --no-mqtt   # on a clip, prints KẾT QUẢ
pytest                                                 # no camera, model or broker needed (pytest.ini sets src/ and tests/)
python tools/pick_roi.py [image|clip|rtsp] --margin 60  # click the hole outline → prints the ring for config.yaml (plan §6.8)
python tools/track_clip.py <clip> --start 425 --seconds 20 [--detector motion]  # video with green boxes → D:/SwiftletCare/clips/annotated
```

`stream.py` takes `--source <clip|rtsp>`, `--session MORNING_EXIT|EVENING_ENTRY`, `--realtime` (play a file at real speed, camera demo) and `--no-mqtt`. Python 3.11–3.12 (`onnxruntime-gpu` 1.30 needs ≥ 3.11; versions pinned in plan §4). CI runs `pytest` for PRs that touch `ai-pipeline/`.

## Structure

Today:
```
config/config.yaml    camera (source, tiles, mask), model, classes, tracking (ring, extrapolation), sessions, MQTT, push, overlay (show_rings), MJPEG
.env.example          RTSP URL, device/farm/house ids, MQTT login, STREAM_PUSH_URL (copy to .env, never committed)
pytest.ini
requirements.txt
src/
  stream.py           live loop: latest-frame reader, sessions in Vietnam time, state.json, MQTT publisher, 5-minute buckets
  pipeline.py         FramePipeline: mask → motion tracks confirmed by YOLO on 2 tiles (mode motion, one frame late: draw on `shown`) or 2 tiles → YOLO → sv.ByteTrack (mode yolo); is_confirmed() for the counters; draw() green boxes with ids and one bottom-left line of the day's exits, entries and total in Vietnamese (Pillow, DejaVu Sans Bold from matplotlib, sized to the frame), rings only when `overlay.show_rings` or for the tools (the rings count, viewers do not see them)
  motion.py           3-frame difference + MOG2, merge of close-up fragments (split again per YOLO bird), Linker (predicted position, wide gate, MOG2 ghosts matched last, still/crawler filter)
  mjpeg_server.py     MJPEG preview on 127.0.0.1 (encodes only while someone watches)
  stream_pusher.py    pushes the annotated frames to MediaMTX with ffmpeg; masks the password in its logs
  frame_prep.py       mask + tiles, shared with the dataset tools so training and production see the same pixels
  inference.py        ONNX inference, YOLO26 (300, 6) and YOLOv8/11 outputs, per-tile run + merge
  counting.py         RingCounter (each track counted once from where it appeared and was lost, or every crossing; extrapolation at the hole, a track broken at the hole continued across the ring), MultiRingCounter (1–4 rings summed; set_rings() swaps them live), sessions, BucketClock
  remote_config.py    VISION-FR-018: 1–4 rings drawn on the web, from the retained config topic → state/counting_ring.json
  camera_source.py    FARM-FR-004b: camera address from /agent/camera-source (memory only), cameraStatus via ffprobe
tools/setup_node.py   setup code from the stock screen → /agent/enroll → identity written into .env, broker login checked
tools/pick_roi.py     calibration: hole outline → ring (offset by --margin), printed as YAML
tools/extract_frames.py  clip → masked 2-tile frames + draft YOLO labels from motion tracks (--draft tracks) or blobs
tools/track_clip.py  clip segment → video with green boxes + counts; --detector motion until a trained model exists
tools/split_by_day.py    labelled export → train/val/test by recording day + data.yaml
tools/record_session.ps1 daily clip recording (Task Scheduler 05:15/17:15) to D:\SwiftletCare\clips, remuxed to seekable mp4
tests/                counting, motion, inference, frame_prep, state, stream_pusher, pick_roi, dataset_tools, remote_config, annotate (TC-F11-01)
```

Not committed: `.env`, `models/`, `clips/`, `dataset/`, `logs/`, `state.json`, `state/` (the last counting ring received) — clips, frames and datasets live on `D:\SwiftletCare\` (plan §7.1).

## Rules

### Scope and parameters
- **[Bắt buộc]** One detection class, `swiftlet`. Nothing new for predators (rat/snake/owl) or `PREDATOR_DETECTED`; code a PR touches that still refers to them is removed, not extended. `vision/alert` carries only `EDGE_AI_DEGRADED` (THREAT-FR-010), the one alert type the backend accepts from a camera.
- **[Bắt buộc]** Class map, confidence/NMS thresholds, tiles and mask, counting ring and direction, tracking and extrapolation limits, session windows, publish intervals and model path come from `config/config.yaml` — no magic numbers in `src/`. A new tunable goes into the config with a comment.
- **[Bắt buộc]** No threshold or behaviour invented without a source (Report 3, plan, Domain Expert, a measured result). A value picked by hand is labelled as such in the config comment and listed in Report 3 §4.5 (engineering constants, A-4) in the same PR.
- **[Bắt buộc]** Runtime targets the plan's stack: `onnxruntime-gpu` (CUDA only, no CPU fallback) + `supervision` (ByteTrack) — no `torch`/`ultralytics` in `requirements.txt` (they are for training on Colab only). New dependencies are pinned with a lower bound like the existing ones.

### Secrets, data and models
- **[Bắt buộc]** MQTT credentials, `STREAM_PUSH_URL`, the device ID and the API address come from `.env` (`MQTT_PASSWORD` (the device's broker secret; the user name is the device ID), `STREAM_PUSH_URL`, `CAMERA_DEVICE_ID`, `API_BASE_URL`, optionally `MQTT_BROKER`/`MQTT_PORT`/`MQTT_TLS`), never from `config.yaml` or code. The camera RTSP URL carries the camera password: it comes from the backend at run time and stays in memory, or from `CAMERA_RTSP_URL` in `.env` on a development machine; it is never logged or written to disk. A new variable is added to an `.env.example` with a placeholder.
- **[Bắt buộc]** Never commit model weights (`*.onnx`, `*.pt`), clips, frames, datasets, `.env`, logs or `state.json`; extend `.gitignore` when a new artifact folder appears. Record which model version runs (`model.version` in the config, sent as `firmwareVersion` in the heartbeat).
- **[Bắt buộc]** Anything leaving the machine uses TLS in deploy mode (MQTT 8883, `rtsps://` push). The MJPEG preview binds to `127.0.0.1` only; remote viewers go through MediaMTX with backend-checked access.

### MQTT contract with the backend
- **[Bắt buộc]** Topics are per device (Report 4 §7.2): `swiftletcare/dev/{deviceId}/vision/bird-count`, `…/heartbeat` (`{deviceId, modelVersion, fps, defaultRings, cameraStatus}`, `defaultRings` = the `config.yaml` ring so the web shows it as an ordinary ring, `cameraStatus` one of `OK`, `NO_SOURCE`, `AUTH_FAILED`, `UNREACHABLE`, `NO_FRAMES`; sent by its own thread so it still goes out while the camera gives no frames) and `…/vision/alert`. The backend keeps the node's house, so no farm or house ID appears here. The broker refuses any other topic (NFR-10 d).
- **[Bắt buộc]** Every payload carries `deviceId` = the CameraNode `device_id` registered in the backend; the backend drops a message whose `deviceId` differs from its topic.
- **[Bắt buộc]** Payload shapes follow the plan (§6.6) and the backend's `BirdCountPayload` (`backend/src/types/domain.types.ts`, extended per plan §8.2): session message `{deviceId, session_type, entry_count, exit_count, confidence_avg, final, timestamp}`; bucket message `{deviceId, kind: "BUCKET", bucket_start, bucket_minutes, entry_count, exit_count, timestamp}`; heartbeat `{deviceId, firmwareVersion}`. Timestamps are epoch milliseconds. Counts are non-negative integers. A field change lands together with the backend type, the handler and `docs/api/api-spec.yaml` (or names the PR that does).
- **[Bắt buộc]** The one message the node receives is the retained `swiftletcare/dev/{deviceId}/config` with `{deviceId, counting_rings: [{points, into_ring_is_exit}], session_windows, camera_source_version}` (the version only, never the camera password) (0–4 rings, `[]` = deleted, back to the `config.yaml` ring; an older backend's single `counting_ring` is still read; VISION-FR-018, `remote_config.py`): drop it when `deviceId` names another camera, validate it with the same limits as the backend route (3–12 vertices in 0–1), and keep counting with the old ring when it is malformed.
- **[Bắt buộc]** The pipeline sends both entry and exit counts; the backend computes the return rate from the morning exits and the evening entries (BR-12, VISION-FR-009). Do not compute or send `return_rate` from the pipeline.
- **[Nên]** Publish with QoS 1 for counts and QoS 0 for heartbeats; reconnect with `connect_async` + `loop_start` so a broker outage does not stop counting.

### Reliability
- **[Bắt buộc]** The process survives a dropped camera or broker: reconnect with back-off instead of exiting, and run under a supervisor that restarts it on crash (Docker `restart: unless-stopped` or a service manager — REL-NFR-004).
- **[Bắt buộc]** Frame reading never lags behind real time: keep only the latest frame (reader thread), do not process a growing backlog.
- **[Nên]** Counts in progress survive a restart within the same session (`state.json`, plan §6.6).

### Code quality
- **[Bắt buộc]** Logging via `loguru` with file rotation from the config — no `print` in `src/` (a CLI result line in an evaluation run is the exception).
- **[Bắt buộc]** Type hints on public functions and classes; no bare `except:` — catch specific errors or log and re-raise.
- **[Bắt buộc]** Counting logic (ring crossing, direction, extrapolation of fast tracks, ambiguous tracks, session switching, bucket rollover, one count per track) has `pytest` tests that run without a camera, model or broker.
- **[Nên]** Keep `src/` modules importable without side effects (no work at import time); entry points behind `if __name__ == "__main__":`.

### Accuracy claims
- **[Bắt buộc]** Any accuracy number in a PR, README or report comes from the plan §7.7 procedure: clips from test days only (never days used for training), hand counts by two people, error per direction (first the session's own direction: exits in the morning, returns in the evening, BR-12) and for the net count, reported **separately** for well-lit and low-light clips (VISION-FR-016), with model Precision/Recall on the test split. State the conditions; never round a miss into a pass.

## Known debt — not held against PRs that don't touch it

| Where | Out of line | How to pay it |
|---|---|---|
| `src/pipeline.py` | `sv.ByteTrack` is deprecated and removed in supervision 0.31 (pinned `<0.31`) | Move to the `trackers` package before upgrading |

A PR that touches a file in this table **should** pay the debt; it **must** when it makes the debt worse (e.g. adding a predator class or a secret to `config.yaml`).

## Before opening a PR

- **[Bắt buộc]** `pytest` passes; the pipeline runs on at least one clip with `--no-mqtt` and the PR states the resulting counts.
- **[Bắt buộc]** For a payload or topic change: checked against `backend/src/mqtt/mqtt.client.ts`, `BirdCountPayload` and `docs/api/api-spec.yaml`, and tested end-to-end against a local EMQX + backend when the backend handler exists.
- **[Bắt buộc]** For a model, threshold or counting change: before/after numbers on the same clips, following the accuracy rule above.
- **[Bắt buộc]** No weights, clips, datasets or `.env` in the diff.
- **[Bắt buộc]** PR fills `.github/pull_request_template.md`; commits follow `.commitlintrc.json` (scope `vision`; `rpi` is a leftover from the Raspberry Pi design).
