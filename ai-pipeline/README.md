# SwiftletCare AI Pipeline (đếm chim yến)

Python + OpenCV + YOLO (YOLOv8n hoặc YOLO11n, chọn theo số đo ở plan §7.9; không train YOLO26n) chạy bằng ONNX Runtime. Nhận RTSP từ camera IP tại cửa chim ra vào, theo vết mọi vật bay trên cả khung hình bằng chuyển động (kể cả vệt mờ của chim lao qua lỗ), chỉ đếm vết YOLO xác nhận là chim yến (`tracking.mode: motion`; `yolo` = YOLO + ByteTrack, cách cũ) và đếm ra/vào qua vòng khép kín quanh miệng lỗ (kèm ngoại suy cho chim lao qua lỗ quá nhanh), publish số đếm qua MQTT và phát video đã vẽ khung. Yêu cầu: Report 3 §3.8 (VISION-FR) trong [`docs/reports/report3-srs.md`](../docs/reports/report3-srs.md); thiết kế: Report 4 §5.2, D5–D6 ([`docs/reports/report4-sdd.md`](../docs/reports/report4-sdd.md)); kế hoạch chi tiết ở `docs/bird-counting-plan.md`.

> **Phạm vi sau Review 1 (Report 3 §8):** chỉ còn **1 class `swiftlet`** — phát hiện thiên địch (rat/snake/owl) đã bị bỏ. Nút AI là **PC tại nhà yến hoặc máy chủ cloud**, không dùng Raspberry Pi. Live stream có vẽ khung và báo cáo độ chính xác đếm (VISION-FR-014/016) là bắt buộc. Theo Report 3, phiên sáng/chiều do backend tính từ số đếm 5 phút theo lịch đếm của nhà yến (VISION-FR-008, 019); khung giờ trong `config.yaml` chỉ là mặc định (BR-13): backend gửi khung 7 ngày tới trong `config` retained của nút AI (`session_windows`, lưu ở `state/session_windows.json`), nên số trực tiếp cũng theo lịch đếm.

## Chạy local

```bash
cd ai-pipeline
python -m venv .venv && source .venv/bin/activate   # hoặc .venv\Scripts\activate trên Windows
pip install -r requirements.txt                       # cần GPU NVIDIA: chỉ chạy CUDA, không lùi về CPU
# GPU GTX 10xx (Pascal, vd nút AI GTX 1050 Ti): bản 1.30 không hỗ trợ, cài đè sau dòng trên. cuDNN mới hơn 9.8
# không có mã cho Pascal (lỗi "no kernel image"). Máy Windows cần thêm VC++ Redistributable mới (đã gặp: 14.31 làm
# onnxruntime báo "DLL load failed", 14.44 chạy được) và driver NVIDIA nhánh 58x
pip install "onnxruntime-gpu[cuda,cudnn]>=1.26,<1.27" "nvidia-cudnn-cu12==9.8.0.87"
# Muốn nén video đẩy đi bằng GPU: STREAM_ENCODER=h264_nvenc trong .env; driver 58x cần ffmpeg 7.1 trở xuống
python tools/setup_node.py --server https://<tên miền>/api   # nút AI thật: nhập mã cài đặt từ màn Kho thiết bị
cp .env.example .env                                  # máy dev: tự điền CAMERA_RTSP_URL, CAMERA_DEVICE_ID, MQTT_PASSWORD
python src/stream.py                                  # camera thật; xem http://127.0.0.1:8090/stream
python src/stream.py --source D:/SwiftletCare/clips/20261022_morning_01.mp4 --session MORNING_EXIT --no-mqtt
pytest
```

## Cấu trúc

```
config/config.yaml   2 ô + vùng tô đen, model, ngưỡng, vòng đếm, MQTT (địa chỉ camera do Farm Owner nhập trên web, hoặc CAMERA_RTSP_URL trong .env)
models/               Model ONNX (không commit)
src/
  stream.py           Vòng lặp chính: đọc RTSP (giữ frame mới nhất), phiên theo giờ VN, MQTT, số đếm 5 phút
  pipeline.py         Mỗi frame: tô đen → vết chuyển động, YOLO trên 2 ô xác nhận (hoặc 2 ô → YOLO → ByteTrack) → vòng đếm → vẽ ô xanh
  motion.py           Hiệu 3 frame + MOG2, gộp mẩu chim sát camera, nối vết theo vị trí dự đoán, bỏ vật đứng yên/bò
  frame_prep.py       Tô đen + cắt ô, dùng chung với công cụ tách ảnh train
  inference.py        YOLO qua ONNX Runtime (YOLO26 và YOLOv8/11), chạy theo ô rồi gộp
  counting.py         Vòng đếm quanh miệng lỗ + ngoại suy cho chim lao qua lỗ → entry/exit (VISION-FR-005)
  remote_config.py    Vòng đếm Domain Expert vẽ trên web (VISION-FR-018)
  mjpeg_server.py     Xem thử MJPEG trên máy (127.0.0.1:8090)
  stream_pusher.py    Đẩy hình đã vẽ khung lên MediaMTX để xem trên web/mobile
tools/pick_roi.py     Lấy vòng đếm cho config.yaml
tools/extract_frames.py  Tách frame theo 2 ô + nhãn nháp từ tracking để gán nhãn trên Roboflow (plan §7.2)
tools/track_clip.py   Chạy pipeline trên một đoạn clip, ghi video có ô xanh (plan §6.8)
tools/split_by_day.py    Chia train/val/test theo ngày quay (plan §7.4)
tools/record_session.ps1 Quay clip hằng ngày (Task Scheduler) vào D:\SwiftletCare\clips
tests/                pytest cho vòng đếm và các công cụ
```

## Theo dõi và vòng đếm

Camera nhìn vào miệng lỗ ra vào từ trong nhà, nên đếm bằng một **vòng khép kín** quanh miệng lỗ (`tracking.ring` trong `config/config.yaml`), không phải một vạch thẳng. Chim đi vào vòng là chui vào lỗ (**RA**), đi ra khỏi vòng là chui ra (**VỀ**); mỗi vết chim chỉ tính một lần, theo nơi nó xuất hiện và nơi mất so với vòng (`tracking.count_once_per_track`), nên con bay lướt qua hay lượn ở cửa lỗ không bị cộng. Phiên sáng chỉ tính RA, phiên chiều chỉ tính VỀ (BR-12). Camera đặt ngoài nhà thì đổi `tracking.into_ring_is_exit: false`.

Chim được theo dõi trên **cả khung hình** (ô xanh cho mọi con, kể cả đang lượn), chia 2 ô chồng nhau (`camera.tiles`) để chim còn ≥ 15 px trong ảnh đưa vào model; dòng ngày giờ được tô đen (`camera.mask`). Chim qua lỗ bay 150–200 px/frame nên frame trong vòng thường không được phát hiện: vết nhanh mất ngay ngoài vòng mà đi tiếp thì vào vòng tính RA, vết nhanh mới xuất hiện mà lùi lại thì ra từ vòng tính VỀ (`extrapolate_frames`, `extrapolate_min_speed_px`). Vết sinh và mất đều trong vòng thì không rõ chiều, chỉ đếm riêng. Vết mất ở mép khung không tính gì.

1. Lấy một clip có chim. Đo **s** = cỡ một con chim sát miệng lỗ (px), **v** = quãng nó bay giữa hai khung liên tiếp (px).
2. Chạy `python tools/pick_roi.py <ảnh|clip|rtsp> --margin <d>` với `d = max(s, 1,5 × v)` (chim lượn; chim lao qua lỗ do luật ngoại suy lo). Không truyền nguồn thì công cụ lấy `CAMERA_RTSP_URL` trong `.env`.
3. Kéo to cửa sổ, click lần lượt các góc viền ngoài miệng lỗ. Phím `+`/`-` nới hoặc thu vòng 10 px, `z` bỏ điểm cuối, Enter in khối `ring` để chép vào `config.yaml`.
4. Chạy `python tools/track_clip.py <clip> --start <giây> --seconds 20`, xem video có ô xanh trong `D:/SwiftletCare/clips/annotated/`. Chưa có model tự train thì thêm `--detector motion` (vật chuyển động thay cho model) để xem tracker và bộ đếm.
5. Đếm tay rồi so với số máy đếm. Chim chui ra khỏi lỗ mà số RA tăng thì đổi `into_ring_is_exit`.

Giá trị đang dùng ở nhà yến thử nghiệm và cách đo: `docs/bird-counting-plan.md` mục 19.8.

## Train model

Từ clip đến file ONNX: `docs/bird-counting-plan.md` mục 7 (tách frame → gán nhãn trên Roboflow → chia theo ngày → train trên Google Colab T4 → export ONNX → đo sai số đếm). Clip, frame và dataset để ở `D:\SwiftletCare\`, không để trong repo.

## MQTT Topics (SRS v2.1.8: theo nhà yến, không có đoạn zone)

```
swiftletcare/dev/{deviceId}/vision/bird-count   ← số đếm phiên (30 giây/lần) và số đếm 5 phút (kind: BUCKET)
swiftletcare/dev/{deviceId}/heartbeat           ← {deviceId, modelVersion, fps, defaultRings}; im 90 giây là EDGE_AI_DEGRADED
swiftletcare/dev/{deviceId}/config              → counting_rings: 0–4 vòng vẽ trên web, [] = vòng mặc định (VISION-FR-018)
```

## Trạng thái

Chạy được trên clip và camera thật với model chim yến v1 (`models/yolov8n_swiftlet_v1.onnx`, lệch khoảng 10 % so với đếm tay; v2 đang train lại). File model không commit, mỗi AI node tự chép vào `models/`. Model COCO tạm trước đây không nhận ra chim yến trong ảnh hồng ngoại. Chưa triển khai lên VPS. Tiến trình phải tự khởi động lại khi crash (REL-NFR-004).
