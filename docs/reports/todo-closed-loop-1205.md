# Spec ba luồng khép kín sau buổi review với mentor (05/12/2026)

Bản nháp để nhóm duyệt. Tài liệu đã sửa ở bước D-1 của chính PR này ("tài liệu trước, code sau" như G-34, G-36): Report 3 4.3.0, Report 4 2.3.0, BM03 1.5 (dòng 23–25), form đăng ký v3 (Flow 9, mục C, góp ý 24–26) và Tracking §6 (G-37, G-38, G-39). File này chia phần code thành PR, ghi hợp đồng API, dữ liệu, logic, test và màn hình của từng PR, để người làm giao diện duyệt endpoint trước khi backend viết (todo-review2 §0.2 quy tắc 2).

## 1. Vì sao có spec này

Mentor nhận xét: hệ thống IoT thiên về kỹ thuật, các chức năng kỹ thuật nên đi luồng bị rời rạc, không khép kín. Mentor đề xuất ba việc:

1. **Lắp đặt một nhà yến theo kế hoạch.** Chủ nhà yến lập kế hoạch (bao nhiêu nhà, zone, thiết bị) và gửi Quản trị viên. Quản trị viên cấp thiết bị. Chủ nhà yến hoặc Kỹ thuật viên nhận, kiểm đủ hay thiếu, lắp và kích hoạt có checklist và ảnh. Kết thúc khi nhà nhận được chỉ số cảm biến.
2. **Phiếu việc tự sinh từ cảm biến phải có kết cục.** Nhận phiếu thì làm gì, chụp ảnh xong thì sao, hư hỏng thì xử lý thế nào, ngưỡng sai thì điều chỉnh ra sao.
3. **Nhật ký relay và đề xuất hệ số.** Ghi lúc nào relay bật tắt, theo điều kiện nào; hết mỗi ngày đề xuất chỉnh hệ số mờ để relay bớt bật tắt và bớt cảnh báo giả.

Cả ba dùng lại cơ chế đã có (kho thiết bị, quét nhãn SF-01, phiếu công việc có checklist và ảnh, kiểm tra hồi phục BR-41, đề xuất hệ số BR-06). Không thêm phần cứng, không đổi firmware.

## 2. Đã chốt trong tài liệu

| Việc | Report 3 4.3.0 | Report 4 2.3.0 | Gap |
| --- | --- | --- | --- |
| Lắp đặt và đưa nhà vào vận hành: luồng chính mới MF-09 | FARM-FR-016…021, OPS-FR-011, BR-47, §6.25, §6.26, §2.4 chú thích ⁵ | D23, DF-18, SM-25, SM-26, AD-13, `installationplans` | G-37 |
| Kết cục của một lần xử lý tại chỗ; vi phạm ngưỡng kéo dài mở phiếu | OPS-FR-010, 011, BR-39, §6.10, §6.19 | D24, SM-10, SM-19, AD-02 | G-38 |
| Nhật ký relay, rà soát đóng cắt mỗi ngày, đề xuất khi có cảnh báo giả | ENV-FR-031, ANALYTICS-FR-018, 019, EXPERT-FR-023, BR-06, 36, 48, 49, §6.11 | D25, DF-19, `relayevents`, SM-11 | G-39 |

Hằng số mới (Report 3 §4.5): `breach_visit_min` 60 phút; kế hoạch 0–4 bộ điều khiển/zone, 0–2 AI node/nhà; ít nhất 1 ảnh mỗi phiếu lắp đặt; tuổi thọ mục tiêu của relay 365 ngày, nên ngân sách khoảng 274 lần đóng cắt/ngày; chu kỳ ngắn dưới 10 s; đánh đổi tối đa 2 điểm % thời gian trong ngưỡng; cảnh báo giả: 14 ngày, ≥ 5 cảnh báo, ≥ 50 % là giả. Report 4 §5.5 (vị trí trong code) thêm cùng PR code của từng hằng số.

## 3. Chia PR, người làm, thứ tự

Theo todo-review2 §0.2: `backend/` do Bảo và Kiệt viết; web Chủ nhà yến và Quản trị viên là của Nhi; web Kỹ thuật viên và Chuyên gia là của Tuấn; `mobile/src/` là của Len. Sau G-33 và G-36, Bảo làm cả phần web của các gap đó; mỗi PR web dưới đây hỏi chủ file trước khi Bảo nhận.

| PR | Nhánh | Nội dung | Người làm | Phụ thuộc |
| --- | --- | --- | --- | --- |
| D-1 | `docs/closed-loop-flows` | Tài liệu (mục 2) và file này | Bảo | — |
| B-1 | `feat/g38-visit-outcome` | Backend G-38: kết cục, `WAITING_PARTS`, yêu cầu thay thiết bị, đề xuất ngưỡng, vi phạm kéo dài mở phiếu | Bảo | D-1 |
| W-1, M-1 | `feat/g38-visit-outcome-web`, `…-mobile` | Bước "báo xong" chọn kết cục; trang Quản trị viên cấp máy thay; hàng đề xuất ở hàng đợi chuyên gia | Tuấn (kỹ thuật viên, chuyên gia), Nhi (admin), Len (mobile) | B-1 |
| B-2 | `feat/g39-relay-log` | Backend nhật ký relay: `relayevents`, hai endpoint đọc | Kiệt hoặc Bảo | D-1 |
| W-2, M-2 | `feat/g39-relay-log-web`, `…-mobile` | Tab "Nhật ký relay" ở trang Zone | Nhi (web), Len (mobile) | B-2 |
| B-3 | `feat/g37-installation` | Backend kế hoạch lắp đặt, phiếu lắp đặt, kiểm tra vận hành | Bảo | B-1 (dùng `WAITING_PARTS` và yêu cầu thay máy) |
| W-3, M-3 | `feat/g37-installation-web`, `…-mobile` | Web: Chủ nhà yến lập kế hoạch, Quản trị viên cấp máy. Mobile: nhận hàng bằng quét nhãn, phiếu lắp đặt | Nhi (web), Len (mobile) | B-3 |
| B-4 | `feat/g39-switching-review` | Rà soát đóng cắt mỗi ngày, đề xuất có tính số lần đóng cắt, đề xuất khi có cảnh báo giả | Kiệt (`fuzzyModel.util`) và Bảo | B-2, B-1 (kết cục `FALSE_ALERT`) |
| W-4, M-4 | `feat/g39-switching-review-web`, `…-mobile` | Thẻ rà soát ở tab Nhật ký relay; đề xuất trong hàng đợi chuyên gia | Tuấn, Nhi, Len | B-4 |
| T-1 | `docs/closed-loop-tests` | Ca test Report 5 (`report5/tc.py`), sinh lại Word của BM03 và form v3 | Bảo | các PR code |

> Ghi chú M-1 (09/12/2026, Len): phần chủ trại trên mobile đã viết — bảng báo xong chọn kết cục (Đã xử lý xong · Báo động giả với số đo và đề xuất · Thiết bị hỏng · Chưa xử lý được), thẻ Kết cục và thẻ Thiết bị thay từ kho (quét nhãn nhận máy) ở chi tiết phiếu. Bảng báo xong dùng chung nên kỹ thuật viên cũng có kết cục. Phần chuyên gia (09/12/2026): đề xuất sửa thông số (`kind=PROPOSAL`) có sheet riêng — số đề xuất sửa được, Áp dụng / Bác kèm lý do, cảnh báo đã đếm của rà soát báo động giả, mở phiếu gốc — trong Việc chờ, Duyệt nhanh, thông báo và nút "Mở đề xuất" của thẻ Kết cục; Chủ nhà yến chỉ xem sheet này ở mọi trang trại; trang trại chưa có chuyên gia thì đề xuất chờ tới khi có (BR-22). Phần kỹ thuật viên (09/12/2026): chi tiết phiếu riêng có thẻ Kết cục (chỉ xem, không có nút mở đề xuất), thẻ Thiết bị thay từ kho (quét nhãn nhận máy), câu nhắc bước khi chờ thiết bị thay, bộ lọc "Chờ thiết bị thay" ở danh sách phiếu. Còn: chạy thử trên máy thật.

> Ghi chú M-2, M-4 (09/12/2026, Len): phần chủ trại trên mobile đã viết — trang `relay-log/[zoneId]` (chip 7 ngày, thẻ rà soát đóng cắt, số lần đóng cắt theo giờ, từng lần đổi kèm nguyên nhân), mở từ Phân tích › Điều khiển và phần relay màn nhà. Phần chuyên gia (09/12/2026): cùng trang, mở từ Phân tích và màn nhà của chuyên gia; "Xem đề xuất hệ số" vào Việc chờ; sheet đề xuất hệ số ghi nguồn "Rà soát bật tắt", người gửi Hệ thống, ngày rà soát và số lần bật tắt dự kiến. Phần kỹ thuật viên (09/12/2026): cùng trang, mở từ phần relay ở tab Thiết bị của màn nhà, không có nút "Xem đề xuất hệ số". Còn: Chủ nhà yến duyệt đề xuất của rà soát trên trang trại chưa có chuyên gia, chạy thử trên máy thật. *(Len, 13/12, sửa theo review PR #446: kéo để tải lại nhật ký relay tải lại cả nhật ký và biểu đồ theo giờ của ngày đã qua; hôm nay tải xong khoảng mới rồi mới đổi.)*

> Ghi chú M-3 (09/12/2026, Len): phần chủ trại trên mobile đã viết — trang `installation/[houseId]` (lập, sửa, gửi, quét nhãn nhận máy, báo thiếu hay hỏng, huỷ), khối "Lắp đặt" ở tab Việc & cảnh báo, mục ở Cài đặt nhà, phiếu `INSTALLATION` trong chi tiết phiếu (thiết bị, kiểm tra vận hành, checklist lắp đặt). Phần kỹ thuật viên (09/12/2026): màn kế hoạch riêng (`TechnicianInstallationScreen`: chỉ kế hoạch đã gửi, quét nhãn nhận máy, báo thiếu hay hỏng), dòng "Lắp đặt" ở tab Việc của màn nhà, phiếu lắp đặt trong chi tiết phiếu riêng (thiết lập thiết bị mở Cài đặt nhà với `?setup`, checklist, khoá báo xong khi chưa thiết lập). Còn: chạy thử trên máy thật. *(Len, 13/12, sửa theo review PR #446: sửa bản nháp trên mobile giữ và gửi lại `skip_checklist` (mục checklist mặc định bỏ chọn trên web) thay vì ghi đè thành rỗng, có test; chuyên gia mở phiếu lắp đặt không còn tải kế hoạch (403).)* *(Len, 15/12, nhánh `feat/mobile-web-parity`: bỏ nút "Xem kế hoạch lắp đặt" trong chi tiết phiếu; ảnh của phiếu và của checklist chạm vào mở popup xem lớn, chạm ra ngoài là đóng, cho cả ba vai; chưa thử trên máy.)* *(Len, 15/12, cùng nhánh, cho kỹ thuật viên như web: nút "Đã nhận" trên từng máy đã cấp (xác nhận mã rồi nhận, không cần quét nhãn), xem lại kế hoạch đã đóng gần nhất, đăng ký camera đếm chim xong nhập luôn địa chỉ camera IP và chờ tới khi có hình; tiến độ kế hoạch không tính máy đã gỡ, cả ở màn chủ trại; chưa thử trên máy.)* *(Len, 15/12, cùng nhánh, cho chủ trại như web: form kế hoạch chọn hoặc bỏ từng mục kiểm có sẵn theo loại máy, nút "Đã nhận" trên từng máy đã cấp, đăng ký camera đếm chim xong nhập luôn địa chỉ camera IP và chờ tới khi có hình; chưa thử trên máy.)*

Lý do thứ tự: B-1 nhỏ nhất và B-3 cần cơ chế thay máy của nó; B-2 chỉ ghi và đọc, demo được ngay; B-4 cần vài ngày dữ liệu thật của B-2 mới có kết quả để demo.

## 4. B-1 — Kết cục của lần xử lý (G-38)

### 4.1 Dữ liệu

- `WORK_ORDER_STATUSES` thêm `WAITING_PARTS`. Đây là enum dùng chung: thêm vào `frontend/src/types/` và `mobile/src/types/` trong cùng PR, hoặc ghi rõ PR web, mobile nào theo sau.
- `workorders` thêm:
  - `outcome`: `FIXED | FALSE_ALERT | DEVICE_DAMAGED | NOT_RESOLVED`;
  - `false_alert`: `{ measured_value, proposed, review_id }`, `proposed` là các khoá của nhóm tham số theo loại cảnh báo (`THRESHOLD_BREACH`, `FORECAST_BREACH` → `thresholds`; `NOISE_ANOMALY` → `detection`; `LOW_RETURN_RATE` → `return_rate_drop`);
  - `damage`: `{ part, replaced_on_site }`, `part` là chữ tự do (kho chỉ có Bộ điều khiển và Camera đếm chim, nên máy thay theo loại thiết bị của phiếu, không theo bộ phận);
  - `replacement`: `{ kind: SENSOR | CAMERA, provisioned_device_id, requested_at, allocated_at, allocated_by, received_at }`;
  - `tried_note`;
  - `result` thêm `FALSE_ALERT`.
- `parameterreviews` thêm:
  - `kind: CHANGE | PROPOSAL` (mặc định `CHANGE` cho bản ghi cũ);
  - `source: OWNER | TECHNICIAN | FALSE_ALERT_REVIEW`;
  - `work_order_id`;
  - `status` thêm `PROPOSED | REJECTED`;
  - index unique một phần mới `{ target_id, group, source }` khi `PROPOSED`. Index cũ chỉ phủ `PENDING_REVIEW`, nên một đề xuất không chặn thay đổi của Chủ nhà yến và ngược lại.
- Chạy `npm run db:script`. Không cần migration: bản ghi cũ không có `kind` thì đọc là `CHANGE`.

### 4.2 API (thêm vào `api-spec.yaml` cùng PR)

| Method, đường dẫn | Ai | Vào | Ra, lỗi |
| --- | --- | --- | --- |
| `POST /work-orders/:id/done` (đã có, mở rộng) | Kỹ thuật viên của nhà, Chủ nhà yến | multipart: `outcome` (không gửi = `FIXED`, để web và mobile hiện tại vẫn chạy tới W-1/M-1), `cause`, `work_note`, `photos[]`; `FALSE_ALERT`: `measured_value`, `proposed[khoá]`; `DEVICE_DAMAGED`: `part`, `replaced_on_site` (bool); `NOT_RESOLVED`: `tried_note` | Phiếu sau khi đổi trạng thái. 422 thiếu trường của kết cục; 422 `FALSE_ALERT` cho loại cảnh báo không có tham số chỉnh được (kể cả `SENSOR_ANOMALY`, Report 3 4.3.1); 409 sai trạng thái |
| `POST /work-orders/:id/replacement/receive` | Kỹ thuật viên của nhà, Chủ nhà yến | `deviceId` (quét nhãn) | Phiếu về `IN_PROGRESS`. 409 nhãn không phải máy được cấp; 409 phiếu không ở `WAITING_PARTS` |
| `GET /admin/replacement-requests` | Quản trị viên | `?status=OPEN|ALLOCATED` | Danh sách: trang trại, nhà, loại máy, thiết bị hỏng, lúc yêu cầu (không dữ liệu vận hành) |
| `POST /admin/replacement-requests/:workOrderId/allocate` | Quản trị viên | `provisionedDeviceId` | 409 máy đang dùng, đã thu hồi, khác loại, đã cấp cho nơi khác |
| `GET /expert-activity/reviews?kind=PROPOSAL` (đã có, thêm lọc) | Chuyên gia, Chủ nhà yến | — | Đề xuất kèm phiếu, số đo tại chỗ, ảnh |
| `PUT /expert-activity/reviews/:id/apply` | Chuyên gia (Chủ nhà yến khi trang trại không có chuyên gia) | `values` của nhóm, không gửi thì dùng số đề xuất | Áp qua hàm sửa ngưỡng sẵn có, lịch sử ghi nguồn `PROPOSAL`; 409 không ở `PROPOSED` |
| `PUT /expert-activity/reviews/:id/reject` | như trên | `note` | Báo cho người đề xuất |

`PUT /reviews/:id/accept` đã có và dành cho thay đổi `PENDING_REVIEW`, nên đề xuất dùng `apply`/`reject` riêng (cùng kiểu `PUT` của router).

### 4.3 Logic

- `completeWorkOrder`: phiếu `REPAIR` ghi `outcome` (không gửi = `FIXED`).
  - `FIXED`, hoặc `DEVICE_DAMAGED` đã thay tại chỗ: giữ luồng cũ, sang `VERIFYING`.
  - `FALSE_ALERT`: sang `AWAITING_APPROVAL` với `verified: false`, `result: FALSE_ALERT`; mở review `PROPOSAL` nhóm `thresholds` của zone, ghi `new_values` từ đề xuất. Không áp ngưỡng.
  - `DEVICE_DAMAGED` không thay tại chỗ: sang `WAITING_PARTS`, ghi `replacement.requested_at`, báo Quản trị viên (in-app).
  - `NOT_RESOLVED`: giữ `IN_PROGRESS`, báo Chủ nhà yến ngay.
  - Phiếu `PREVENTIVE` giữ nguyên luật checklist.
- Quản trị viên cấp máy thì báo người yêu cầu và Chủ nhà yến. Khi nhận máy (quét nhãn) phiếu về `IN_PROGRESS`; kỹ thuật viên thay máy bằng luồng thay sẵn có (FARM-FR-008, `device_left`), rồi báo xong `FIXED`.
- Vi phạm ngưỡng kéo dài: `openWorkOrdersForLongBreaches()` chạy cạnh `openWorkOrdersForOutages()` trong `recoveryCheck.job`. Nó tìm `THRESHOLD_BREACH` còn `ACTIVE`/`ACKNOWLEDGED`, `created_at` cũ hơn `BREACH_VISIT_MIN` (60 phút), zone còn điều khiển tự động (không relay nào `MANUAL`). Mỗi cảnh báo một phiếu, dựa trên index unique sẵn có.
- `escalate…`, `verifyWorkOrders` bỏ qua `WAITING_PARTS`. MTTR vẫn tính đến lúc đóng phiếu, gồm cả thời gian chờ máy (BR-40 không đổi).
- Hủy phiếu ở `WAITING_PARTS` thì hủy luôn yêu cầu thay máy chưa cấp.

### 4.4 Test bắt buộc (integration, `tests/integration/workOrderOutcome.test.ts`)

Mỗi kết cục đi đúng trạng thái; 422 cho từng trường thiếu; `FALSE_ALERT` trên `SENSOR_FAULT` bị 422; đề xuất không đổi ngưỡng cho tới khi chấp nhận; chấp nhận áp ngưỡng và ghi lịch sử; nhận sai nhãn bị 409; Quản trị viên cấp máy khác loại bị 409; vi phạm 61 phút mở một phiếu, 59 phút không mở, relay `MANUAL` không mở; kỹ thuật viên nhà khác bị 403; chuyên gia gọi `done` bị 403.

## 5. B-2 — Nhật ký relay (G-39, phần ghi và đọc)

### 5.1 Dữ liệu

Collection `relayevents`: `node_id`, `zone_id`, `at`, `relay`, `state`, `mode`, `cause`, `temperature`, `humidity`, `demand_pct`, `compensation_pct`, `override_log_id`. Index unique `{ node_id, relay, at }`, index `{ zone_id, at }`, TTL 90 ngày trên `at` (BR-36). Chạy `db:script` và `migrate:retention` để có TTL.

### 5.2 Ghi

Ghi trong `device.service#confirmRelayStatus`: so `node.relay_states` trước với `states` mới, mỗi relay đổi thì thêm một dòng (best-effort, lỗi chỉ log, như `relayOverrideLog`). Nguyên nhân xét theo thứ tự:

1. Relay báo `MANUAL` → `MANUAL`, kèm log can thiệp đang mở (người, hạn).
2. Relay vừa rời `MANUAL` (`leftManual`) → `OVERRIDE_END`.
3. Mẫu telemetry mới nhất cũ hơn 20 s (2 chu kỳ, BR-18), hoặc nhiệt độ hay độ ẩm thuộc `stale_fields` → `SAFE_STATE`.
4. Relay phun sương tắt khi zone có `MISTING_INEFFECTIVE` đang mở của bộ điều khiển → `MISTING_LATCH`.
5. Còn lại → `AUTO`, với nhiệt độ, độ ẩm, `misting_pct` hoặc `ventilation_pct` của mẫu mới nhất, và `compensation_pct` đang có hiệu lực của bộ điều khiển. Loa: `AUTO`, không có nhu cầu.

Tin `relay/status` bị bỏ qua (tin AUTO cũ tới sau lệnh tay) thì không ghi. Tin retained đã bị bỏ từ trước.

### 5.3 API

| Method, đường dẫn | Ai | Vào | Ra |
| --- | --- | --- | --- |
| `GET /analytics/relay-log` | Chủ nhà yến, Kỹ thuật viên của nhà, Chuyên gia; Quản trị viên 403 | `zoneId`, `from`, `to` (tối đa 7 ngày), `relay?`, `cause?`, `page`, `limit` | Các dòng, phân trang |
| `GET /analytics/relay-log/hourly` | như trên | `zoneId`, `from`, `to` (tối đa 7 ngày) | Mỗi giờ, mỗi relay: số lần đóng cắt tự động và tay; `budget_per_day`; các khoảng mất kết nối lấy từ `NODE_OFFLINE` của bộ điều khiển trong zone |

### 5.4 Test

Một chuỗi `relay/status` và telemetry dựng sẵn cho ra đúng nguyên nhân cho từng nhánh 1–5; tin không đổi relay không ghi; tin lặp không ghi lần hai; quyền 403 cho Quản trị viên và kỹ thuật viên nhà khác; số mỗi giờ khớp các dòng.

## 6. B-3 — Kế hoạch lắp đặt (G-37)

### 6.1 Dữ liệu

Collection `installationplans`:

- Trường của kế hoạch: `farm_id`, `house_id`, `created_by`, `status` (`DRAFT | SUBMITTED | ALLOCATED | INSTALLING | COMMISSIONED | CANCELLED`), `note`, `return_reason`, `extra_checklist[]`, `submitted_at`, `allocated_at`, `commissioned_at`.
- Mảng `devices[]`, mỗi phần tử: `kind` (`SENSOR | CAMERA`), `zone_id` (bỏ trống với camera), `provisioned_device_id`, `work_order_id`, `node_id`, `received_at`, `replacement_requested_at`, `commissioned_at`.
- Index unique một phần `house_id` khi `status` khác `COMMISSIONED`, `CANCELLED`; index `devices.provisioned_device_id`.

Trạng thái mỗi máy (SM-26) suy ra từ các trường trên, không lưu riêng.

`workorders` thêm `kind: INSTALLATION` và `installation_plan_id`. Checklist mặc định theo loại, chữ do nhóm viết và một kỹ thuật viên đọc trước khi phát hành (FARM-FR-019):

- bộ điều khiển: ảnh vị trí lắp, ảnh dây và nguồn, đủ năm cảm biến, nhãn còn đọc được;
- AI node: ảnh vị trí camera, camera thấy rõ lỗ ra vào, nhãn còn đọc được.

Các mục thêm của kế hoạch nối vào cuối.

### 6.2 API (`routes/installationPlans.route.ts`, router mới `/installation-plans`)

| Method, đường dẫn | Ai | Vào | Ghi chú, lỗi |
| --- | --- | --- | --- |
| `POST /installation-plans` | Chủ nhà yến | `houseId`, `zones: [{ zoneId, controllers }]`, `cameras`, `note`, `extraChecklist[]` | 422 số ngoài khoảng hoặc không có máy nào; 409 nhà đã có kế hoạch đang mở |
| `PUT /installation-plans/:id` | Chủ nhà yến | như trên | Chỉ khi `DRAFT` (409) |
| `POST /installation-plans/:id/submit` | Chủ nhà yến | — | Báo các Quản trị viên |
| `POST /installation-plans/:id/cancel` | Chủ nhà yến | `reason` | Trước khi nhận máy đầu tiên (409); trả máy đã cấp |
| `GET /installation-plans` | Chủ nhà yến, Kỹ thuật viên (nhà được giao), Quản trị viên | `?houseId`, `?status` | Quản trị viên thấy mọi trang trại, chỉ cấu trúc và số lượng |
| `GET /installation-plans/:id` | như trên | — | Tiến độ từng máy: kho, nhận, phiếu và ảnh, đăng ký, dữ liệu đầu, vận hành |
| `POST /installation-plans/:id/return` | Quản trị viên | `reason` | `SUBMITTED` → `DRAFT` |
| `POST /installation-plans/:id/allocate` | Quản trị viên | `items: [{ index, provisionedDeviceId }]` | 409 máy đã cấp, thu hồi, đang dùng, khác loại; đủ hết thì `ALLOCATED` |
| `POST /installation-plans/:id/receive` | Chủ nhà yến, Kỹ thuật viên của nhà | `deviceId` | 409 nhãn không thuộc kế hoạch; lần đầu chuyển `INSTALLING`; mở phiếu lắp đặt |
| `POST /installation-plans/:id/report` | như trên | `index`, `problem: MISSING | DEFECTIVE`, `note`, `photo` | Mở yêu cầu thay máy (dùng lại cơ chế của B-1) |

### 6.3 Logic

- **Giữ chỗ (BR-47).** `device.service` lúc đăng ký (FARM-FR-003, 004) gọi `installationPlan.service#assertNotReservedElsewhere(provisionedDeviceId, houseId)`: máy đang được cấp cho kế hoạch mở của nhà khác thì 409 `DEVICE_RESERVED`. Đăng ký đúng nhà thì gắn `node_id` vào dòng kế hoạch; khác zone dự kiến thì dời dòng sang zone đó và báo Chủ nhà yến.
- **Kiểm tra vận hành.** `verifyWorkOrders` với phiếu `INSTALLATION` ở `VERIFYING`:
  - bộ điều khiển phải `ONLINE`, `config_sync` `APPLIED`, đủ mọi chỉ số trong 10 phút gần nhất (dùng lại hàm kiểm "đủ chỉ số" của `resolveRecoveredSensorAlerts`);
  - AI node phải `camera_status` `OK` từ ít nhất 10 phút (`camera_status_at`) và `fps` > 0;
  - chưa đạt thì trả về chỉ số còn thiếu để màn hình ghi rõ.
- **Duyệt.** Chủ nhà yến duyệt phiếu thì ghi `commissioned_at` của dòng. Dòng cuối thì kế hoạch `COMMISSIONED`, báo Chủ nhà yến và Quản trị viên.
- **Xoá và hủy.** `farm.service#deleteHouse` hủy kế hoạch đang mở và các phiếu lắp đặt. Hủy kế hoạch thì trả máy chưa đăng ký về kho.
- **Phạm vi Quản trị viên.** Dùng scope `device` của `farmAccess.util`; không trả telemetry hay cảnh báo môi trường (FARM-FR-009).

### 6.3b Đã làm khác plan (B-3)

- Máy thay của một dòng kế hoạch cấp bằng chính `POST /installation-plans/:id/allocate`, không qua `replacement` của B-1: máy báo thiếu chưa có phiếu nào. Phiếu lắp đặt ở `WAITING_PARTS` không có `replacement`, nên danh sách `GET /admin/replacement-requests` chỉ lấy phiếu có trường đó.
- Ghi `DEFECT` một mục checklist của phiếu lắp đặt (máy chưa đăng ký) có cùng tác dụng với `report` `DEFECTIVE`, không mở phiếu sửa chữa. Máy đã đăng ký thì 409, dùng luồng thay thiết bị.
- Kiểm vận hành là hàm riêng `verifyInstallationWorkOrders` trong `recoveryCheck.job`, tính 10 phút từ lúc báo xong (`sensorReadingsRecovered`); lý do còn thiếu lưu ở `commission_check.missing` của phiếu.
- Checklist bộ điều khiển ghi "Mọi cảm biến đã nối và có số đo" thay vì "đủ năm cảm biến": telemetry có sáu chỉ số RS485.
- Phiếu lắp đặt không huỷ được bằng tay (409); xoá nhà huỷ kế hoạch mở và phiếu của nhà như mọi phiếu khác.

### 6.4 Test

Đi trọn một kế hoạch 2 zone × 1 bộ điều khiển + 1 camera đến `COMMISSIONED`; kế hoạch thứ hai cho cùng nhà bị 409; máy đã giữ chỗ đăng ký vào nhà khác bị 409; nhãn lạ khi nhận bị 409; báo thiếu thì mở yêu cầu và cấp lại; phiếu lắp đặt thiếu ảnh bị 422; thiếu một chỉ số thì ở lại `VERIFYING`; quyền 403 cho chuyên gia, kỹ thuật viên nhà khác, và Quản trị viên khi tạo kế hoạch.

## 7. B-4 — Rà soát đóng cắt mỗi ngày (G-39, phần đề xuất)

### 7.1 Mô hình đóng cắt trong `fuzzyModel.util`

Chia theo thời gian cho relay đóng cắt 2 lần mỗi cửa sổ khi nhu cầu nằm giữa 0 và 100 %, và 0 lần khi bằng 0 hay 100 %. Vì vậy trong một bước mô phỏng 10 phút, số lần đóng cắt ước tính bằng `2 × 600 / window` khi `0 < nhu cầu < 1`. Xung bật `nhu cầu × window` ngắn hơn 10 s là một chu kỳ ngắn. `simulate` trả thêm `switches` và `shortCycles` mỗi relay. `searchTuning` thêm `fuzzy_window_sec` vào lưới, giữ khoảng 120 tổ hợp (ví dụ 6 giá trị cửa sổ × lưới hiện có rút gọn; chốt lưới trong PR). Phần mô phỏng này chỉ ở backend, không đổi đầu ra mờ, nên `FuzzyControl.cpp` không đổi. Nhưng test dùng chung của ENV-FR-010, 011 vẫn phải xanh.

### 7.2 Job `switchingReview.job.ts`, 00:20 giờ Việt Nam

Với mỗi zone có bộ điều khiển:

1. Đếm `relayevents` của ngày hôm trước: chỉ nguyên nhân `AUTO` tính vào ngân sách `RELAY_SERVICE_LIMITS.switches / RELAY_TARGET_LIFE_DAYS`; chu kỳ ngắn là hai dòng `AUTO` liên tiếp của một relay cách nhau dưới 10 s.
2. Vượt ngân sách hoặc có chu kỳ ngắn thì chạy `getTuningSuggestion(…, { minimiseSwitching: true })`: chọn bộ ít đóng cắt nhất mà thời gian trong ngưỡng dự đoán không thấp hơn bộ hiện tại quá 2 điểm. Có bộ như vậy thì mở `coefficientproposals` với `source: SWITCHING_REVIEW`, `submitted_by` trống, `predicted` gồm thời gian trong ngưỡng và số lần đóng cắt. Đề xuất đang mở của zone chuyển `SUPERSEDED` (§6.11).
3. Đếm cảnh báo giả (BR-49) trên 14 ngày, theo zone (nhà với `LOW_RETURN_RATE`) và loại suy luận. Một cảnh báo là giả khi:
   - bị bác (`DISMISSED`);
   - kiểm tra tại chỗ ghi `NOTHING_UNUSUAL`;
   - phiếu kết thúc `FALSE_ALERT`.
   Đủ ngưỡng thì mở review `PROPOSAL`, `source: FALSE_ALERT_REVIEW`, nhóm theo bảng BR-49, không kèm giá trị.

### 7.3 API

| Method, đường dẫn | Ai | Ra |
| --- | --- | --- |
| `GET /analytics/switching-review?zoneId&date` | Chủ nhà yến, Kỹ thuật viên của nhà, Chuyên gia | Tính tại chỗ từ `relayevents`: số lần đóng cắt, thời gian bật, chu kỳ ngắn, tỉ lệ theo nguyên nhân, ngân sách, đề xuất đã mở (nếu có) hoặc lý do không đề xuất (ít dữ liệu, R² thấp, đánh đổi quá 2 điểm) |

Không thêm collection lưu kết quả rà soát: mọi số tính lại được từ `relayevents` trong 90 ngày.

### 7.3b Đã làm khác plan (B-4)

- Lưới 120 bộ: `humidityBand` 5 giá trị × `tempBand` 3 × `fanDryLevel` 2 × `fuzzy_window_sec` {60, 120, 300, 600}. Bước 10 phút không thấy cửa sổ đổi khí hậu, nên gợi ý thường (ANALYTICS-FR-010) giữ cửa sổ hiện tại; chỉ rà soát đóng cắt đổi cửa sổ.
- `getTuningSuggestion` tách lõi `suggestTuning(zone, now, { minimiseSwitching })` để job gọi không cần người dùng.
- Đề xuất của rà soát (`source: SWITCHING_REVIEW`) trên trang trại chưa có chuyên gia do Chủ nhà yến duyệt (BR-22, chú thích ¹ của Report 3 §2.4); route duyệt và từ chối đề xuất hệ số không còn chặn ở `requireRole`, service kiểm người quyết định.
- Cảnh báo giả: không đếm `SENSOR_ANOMALY` (BR-14 cố định, như OPS-FR-010 bản 4.3.1); sau khi một đề xuất được quyết định chỉ đếm cảnh báo mới; đề xuất đang mở chỉ cập nhật bằng chứng, không báo lại. Report 3 lên 4.3.2.
- Rà soát chỉ xét relay phun sương và quạt (loa chạy theo lịch, không có hạn mức).

### 7.4 Test

Unit `fuzzyModel.util`: số đóng cắt của nhu cầu 0, 50 %, 100 % ở cửa sổ 120 s và 600 s; xung 3 % × 120 s là chu kỳ ngắn. Integration: ngày 400 lần tự động mở một đề xuất; ngày 200 lần không mở; đánh đổi 3 điểm không mở và có lý do; 6 `NOISE_ANOMALY` trong đó 4 bị bác mở một review; 4 cảnh báo không mở; lần tay không tính vào ngân sách.

## 8. Màn hình

| Màn | Web | Mobile |
| --- | --- | --- |
| Kế hoạch lắp đặt (Chủ nhà yến) | Trang chi tiết nhà: nút "Lập kế hoạch lắp đặt", form số máy mỗi zone và camera, mục checklist thêm; thẻ tiến độ từng máy | Đọc tiến độ |
| Kế hoạch lắp đặt (Quản trị viên) | Trang "Kế hoạch lắp đặt" cạnh Kho thiết bị: danh sách chờ cấp, cấp máy cho từng dòng (chọn từ kho), trả về có lý do; danh sách yêu cầu thay máy | — |
| Nhận hàng, phiếu lắp đặt (Kỹ thuật viên, Chủ nhà yến) | Nhận bằng gõ mã thiết bị; phiếu lắp đặt như phiếu bảo trì | Quét nhãn từng máy, báo thiếu hay lỗi kèm ảnh; phiếu lắp đặt có checklist, ảnh, nút "Đăng ký thiết bị" mở màn SF-01 sẵn có |
| Kết cục phiếu (Kỹ thuật viên) | Bước báo xong: chọn một trong bốn kết cục, chỉ hiện trường cần | Như web; ảnh chụp ngay trong bước |
| Đề xuất (Chuyên gia; Chủ nhà yến khi không có chuyên gia) | Hàng đợi chuyên gia thêm nhóm "Đề xuất": ngưỡng từ phiếu, cảnh báo giả, hệ số từ rà soát đóng cắt | Màn "Việc chờ chuyên gia" thêm nhóm tương ứng |
| Nhật ký relay (Chủ nhà yến, Kỹ thuật viên, Chuyên gia) | Tab ở trang Zone: biểu đồ đóng cắt mỗi giờ có đường ngân sách, giờ mất kết nối tô xám, bảng thay đổi lọc theo relay và nguyên nhân, thẻ rà soát hôm qua | Tab ở màn Zone, cùng nội dung, bảng rút gọn |

Chi tiết từng màn (API, trường, quyền, kiểm): `todo-closed-loop-fe-1206.md`.

Chữ trên màn theo bảng thuật ngữ FE_Design §6.2: "phiếu công việc", "Bộ điều khiển", "Zone", không hiện mã enum hay mã yêu cầu.

## 9. Việc mở cần hỏi

1. **Ngân sách 274 lần/ngày có thể thấp hơn thực tế.** Với cửa sổ 120 s và nhu cầu nằm giữa, mỗi relay đóng cắt tới 1.440 lần/ngày. Dữ liệu thật đầu tiên có thể cho thấy gần như ngày nào cũng vượt, và đề xuất luôn đẩy cửa sổ lên 600 s. Cần hỏi mentor và người phụ trách phần cứng: giữ 100.000 lần của relay cơ (cần số của hãng) hay xét relay bán dẫn (SSR) cho bơm. Hằng số đã ghi "thay bằng số của hãng".
2. **`breach_visit_min` 60 phút có thể mở nhiều phiếu vào mùa nóng.** Nếu thử trên staging thấy quá nhiều, đổi hằng số trong Report 3 §4.5 trước rồi mới đổi code.
3. **Quản trị viên làm diễn viên của một luồng chính (MF-09).** Report 3 §2.2 cho phép vì Quản trị viên có thao tác (cấp máy). Hội đồng có thể hỏi vì Quản trị viên vốn là vai hỗ trợ; câu trả lời là Quản trị viên giữ kho thiết bị, không quản lý trang trại.
4. **Sinh lại Word** của BM03 và form v3 (`tools/make_bm03.py`, `make_registration_v3.py`): làm ở T-1, sau khi mentor đồng ý ba dòng 23–25.
