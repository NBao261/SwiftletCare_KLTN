# Spec ghi hình và xem lại phiên đếm chim (07/12/2026, gap G-40)

Tài liệu đã chốt ở PR #393: Report 3 4.4.0 (VISION-FR-021, ALERT-FR-014, BR-36, §4.5), Report 4 2.4.0 (D26, DF-20), BM03 dòng 27. File này là các bước làm code.

## 1. Cách làm đã chọn

Mục tiêu: làm nhanh, không đụng tới AI node, và luôn đủ chỗ trên VPS (50 GB, còn trống 32 GB ngày 07/12/2026).

- **MediaMTX tự ghi** luồng `cam-<mã>` mà AI node đang đẩy lên. Ghi theo đoạn fMP4 dài 10 phút vào `/recordings/cam-<mã>/`. Luồng giữ nguyên 720p, 25 fps, 2,5 Mbps, không nén lại.
  - Tên file theo giờ của máy chạy MediaMTX, nên compose đặt `TZ: UTC`; backend đọc tên file là giờ UTC.
- **MediaMTX tự xoá bản quá 7 ngày** (`recordDeleteAfter: 7d`), backend không phải viết phần này.
- **Backend có job `sessionRecording`, chạy mỗi 10 phút**:
  1. Xoá các đoạn không chồng lên khung giờ đếm nào của nhà. Khung giờ lấy theo lịch đếm của ngày đó, có tính khung tạm.
  2. Khi ổ còn dưới 10 GB trống, xoá đoạn cũ nhất cho tới khi đủ.
  - Job không bao giờ xoá đoạn mới nhất của mỗi camera, vì MediaMTX đang ghi dở đoạn đó.
- **Xem lại qua playback server của MediaMTX** (cổng 9996, Nginx `/playback/`). Dùng chung token 60 giây của live stream. MediaMTX hỏi `/internal/stream-auth` với action `playback`.
  - Video không đi qua backend.
  - Mỗi lần bấm phát hoặc tua, ứng dụng xin token mới rồi mở `/get` từ thời điểm đó.

Ước tính dung lượng cho 1 camera:

| Tình huống | Dung lượng |
| --- | --- |
| Hai khung mặc định (3 giờ/ngày) | khoảng 3,3 GB/ngày, 7 ngày khoảng 23 GB |
| Đoạn đang ghi ngoài khung, chờ job xoá | tối đa khoảng 0,4 GB (2 đoạn 10 phút) |
| Backend ngừng chạy | ổ đầy thêm khoảng 1,1 GB mỗi giờ. Có chốt 10 GB và `restart: unless-stopped` |

Vì sao không bật/tắt ghi ở đầu và cuối mỗi khung: thay cấu hình path qua API của MediaMTX có thể cắt kết nối của AI node, và khung tạm thêm trong ngày sẽ bị lỡ (Report 4 D26).

## 2. API (`docs/api/api-spec.yaml`)

- `GET /devices/camera-nodes/{id}/recordings?date=YYYY-MM-DD`
  - Quyền như `stream-token`: Chủ nhà yến và Chuyên gia của farm, Kỹ thuật viên ở nhà được giao. Administrator nhận 403.
  - Thiếu `date` thì lấy hôm nay (giờ Việt Nam).
  - Trả về `date`, `path` và `sessions[]`. Mỗi phiên gồm:
    - `session` (`MORNING_EXIT` / `EVENING_ENTRY`);
    - `start`, `end` của khung;
    - `spans[]`: các đoạn có hình, cắt theo khung. Chỗ trống giữa các `spans` là lúc AI node mất kết nối.
  - Backend lấy `spans` từ `GET /list` của playback server, dùng một token tự ký cho đúng path.
  - Chưa cấu hình `MEDIAMTX_PLAYBACK_URL` thì trả 503, nhưng chỉ sau khi đã kiểm quyền.
- `POST /internal/stream-auth`: action `playback` cho đường `cam-<id>`, dùng token như `read`. Đường `-raw` thì không cho.
- `GET /alerts/{id}/evidence` thêm trường `recording`: `{ camera_node_id, date, session, at }`, hoặc `null` khi nhà không có camera hay lúc cảnh báo không nằm trong khung giờ đếm.
  - `LOW_RETURN_RATE`: phiên chiều của `sessionDate`, mở từ đầu phiên.
  - Loại theo zone: thời điểm cảnh báo, nếu nó nằm trong một khung của ngày đó.
  - Bản ghi đã bị xoá thì trang xem lại báo "Không còn bản ghi", không báo lỗi.

## 3. Các bước

| Bước | Nội dung | Người làm | Phụ thuộc |
| --- | --- | --- | --- |
| D-1 | `deploy/mediamtx.yml`: ghi, xoá sau 7 ngày, playback. Compose dev và staging: volume `recordings` dùng chung cho MediaMTX và backend, MediaMTX chạy với uid 1000 để backend xoá được. Nginx thêm `/playback/`. `docs/deploy/staging.md` thêm các bước bật | Bảo | PR #393 |
| B-1 | `stream.service`: action `playback`; `listRecordings` (gọi `/list`, cắt theo khung). Route, controller, spec, test | Bảo | D-1 |
| B-2 | `sessionRecording.service` + job: xoá đoạn ngoài khung, chốt 10 GB. Test với thư mục tạm | Bảo | D-1 |
| B-3 | Bằng chứng của cảnh báo suy luận có `recording`. Spec, test | Bảo | B-1 |
| W-1 | Trang Chim ra vào thêm tab "Xem lại": chọn camera, ngày (7 ngày gần nhất), phiên; thanh thời gian có đoạn có hình và chỗ trống; bấm thanh để tua; nhận `?date=&session=&at=` từ link | Bảo | B-1 |
| W-2 | Bằng chứng cảnh báo trên web có nút "Xem lại video" mở W-1 đúng lúc | Bảo | B-3, W-1 |
| M-1 | Màn camera trên mobile: danh sách phiên và phát lần lượt các đoạn `segments[].url` (link ký 1 giờ tới R2, fMP4 qua HTTPS) bằng `expo-video`, như web; link từ bằng chứng cảnh báo. Đã làm cho cả ba role (09/12/2026, Len): trang `camera-replay` mở từ màn nhà của mỗi role và bằng chứng cảnh báo của Farm Owner, chuyên gia (kỹ thuật viên không có bằng chứng, backend chỉ mở cho hai role kia); còn chạy thử trên máy thật | Len | B-1, B-3 |
| S-1 | Bật trên staging (§4), xem lại một phiên thật, đo dung lượng một ngày | Bảo | D-1…W-1 |

D-1, B-1…B-3, W-1 và W-2 gộp trong một PR (`feat/vision-session-recording`). M-1 là PR riêng của Len.

## 4. Bật trên staging (S-1)

1. Pull nhánh, rồi chạy `$C up -d --build backend nginx mediamtx`.
2. Kiểm tra quyền thư mục: `$C exec backend stat -c '%u %U' /recordings` phải ra `1000 node`. Ảnh MediaMTX không có shell nên phải kiểm qua backend. Nếu ra `0 root` thì chạy `$C run --rm --no-deps --user root backend chown -R node:node /recordings`, rồi `$C restart mediamtx`.
3. Sau một phiên đếm, kiểm tra:
   - `$C exec backend ls /recordings/cam-<mã>` có các đoạn của phiên;
   - các đoạn ngoài khung đã bị xoá trong vòng 10 phút;
   - `df -h /` vẫn còn trên 10 GB trống.
4. Trên web, mở tab Xem lại của nhà đó và phát lại phiên vừa ghi.

## 5. Đã thử thật với MediaMTX 1.21.1 (07/12/2026, bản Windows trên máy dev)

Cấu hình `deploy/mediamtx.yml` dùng ở bước thử chỉ khác ba chỗ: địa chỉ hỏi quyền trỏ tới một server giả luôn cho phép, thư mục ghi, và đoạn dài 10 giây. Đẩy một luồng 35 giây bằng ffmpeg (720p, 25 fps, GOP 50).

- MediaMTX nạp cấu hình, playback chạy ở `:9996`. Ghi ra 4 đoạn tên dạng `2026-12-07_22-57-56-949789.mp4`, theo giờ máy (vì thế mới đặt `TZ: UTC`).
- `/list`:
  - trả `[{ start, duration, url }]`;
  - cắt đúng theo `start`/`end`;
  - trả 404 khi khoảng đó không có bản ghi;
  - trả 400 khi camera chưa ghi lần nào, vì chưa có thư mục. Backend coi cả hai là rỗng.
- Lúc xem lại, MediaMTX hỏi quyền với `action: playback`, và `query` có `token=…` mà `viewerTokens` đọc được.
- `/get?format=fmp4` trả `video/mp4` 1280×720, 25 fps. Chromium phát bằng `<video>`: `currentTime` tính từ 0 tại mốc bắt đầu, phát hết 20 giây thì báo `ended`.

## 6. Chưa làm

- Ảnh và clip ngắn lúc có cảnh báo: để giai đoạn sau, như đã chốt ở #393.
- Tải video về máy: không làm. Người xem chỉ phát trong ứng dụng.
