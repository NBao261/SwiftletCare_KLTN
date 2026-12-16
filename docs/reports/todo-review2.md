# Việc cần làm — Review 2 và Iteration 2

Cập nhật 10/11/2026: SRS 4.2.1, SDD 2.2.1 (16 mục BM02 hạn 11/11, PR #147); G-07 đã merge (#137); G-08, G-09 theo SM-12 và FARM-FR-003c mới; G-10, G-12 ghi phần Kiệt làm thay. Trước đó 09/11/2026: theo scope cuối (SRS 4.2.0, SDD 2.2.0, Report 5 1.5.0 với 170 test case, BM04). Các bước đã đánh `[x]` giữ nguyên làm lịch sử; bước nào còn mở mà lệch SRS 4.2.0 thì đã sửa ngay tại chỗ (phân công §0.1, quyết định 8, G-11, G-12, G-15). Trước đó: 03/11/2026 (6 luồng chính, SRS 3.2.0), 27/10/2026 (phân công lại theo vai trò).

**Phần scope cuối (G-20…G-27, EXPERT-FR-021, 022):** các bước chi tiết ở [`todo-final-scope.md`](todo-final-scope.md); làm tiếp ở đó sau khi xong phần của mình trong file này.

**Cách dùng:**
- Trạng thái chỉ ghi ở `project-tracking.md`. File này chỉ liệt kê **các bước** làm từng gap (G-xx).
- Đóng một gap thì trong cùng PR: sửa **đúng dòng** gap của mình ở Project Tracking §6 và trạng thái tính năng ở §3, đổi nguồn test trong `report5/tc.py` từ `todo-auto` sang test thật. **Không** tự sinh lại `report5-test.md` trong PR (file sinh ra, sửa song song sẽ xung đột): Bảo sinh lại trước mỗi mốc.
- Không sửa SRS/SDD để "khớp code"; code theo SRS/SDD. Hằng số mới thì thêm vào Report 3 §4.5, vị trí trong code thì thêm vào Report 4 §5.5.
- Mức ưu tiên: **P0-Tag** phải xong trước khi gắn tag `review-2` · **P0-Nộp** làm sau khi gắn tag, xong trước hạn nộp và buổi Review 2 · **P0-Demo** phải xong trước khi demo Defense 1.1 trên staging · **P1** yêu cầu M của Report 3, chưa chặn tag hay demo · **P2** dọn dẹp, tùy chọn.

## Các quyết định đã chốt (26/10/2026)

1. Một installation phục vụ một chủ sở hữu nhà yến; **không có đăng ký công khai**. Admin tạo tài khoản Farm Owner; co-owner và Domain Expert vào bằng lời mời (BM03 dòng 10).
2. Kênh ngoài app: **cả FCM push và Telegram**.
3. Mobile **giữ đủ phạm vi phiếu** (3.2 b): theo dõi, phân tích số đếm, live stream (HLS), cảnh báo + push, can thiệp tay, setup QR, trạng thái ngày + chấm điểm, báo cáo, thu hoạch, kiểm chứng và tinh chỉnh của chuyên gia.
4. NFR:
   - NFR-04: tốc độ xử lý ≥ tốc độ luồng camera (25 fps).
   - NFR-08: tự động ≥ 95 %; độ ẩm trong ngưỡng ≥ 80 %.
   - NFR-09: P ≥ 0,80, R ≥ 0,80, sai số ≤ 10 %, trên 20 clip 5 phút.
   - NFR-11: MAE60 thấp hơn persistence.
   - NFR-13: ≤ 10 phút.
   - NFR-14: đồng thuận ≥ 70 % kèm khoảng tin cậy 95 %, trên ≥ 14 ngày; kappa có trọng số và Gwet's AC1 chỉ để báo cáo.
5. MQTT **theo thiết bị**: `swiftletcare/dev/{deviceId}/…`, mỗi thiết bị một credential, ACL tĩnh, ESP32 chuyển sang `esp-mqtt` + TLS, bỏ `config/reassign`.
6. Đổi tên cảnh báo `PUMP_DRY` → `MISTING_INEFFECTIVE`, `POWER_OUTAGE` → `UNEXPECTED_RESTART` (+ `reset_reason`), **không giữ alias** ngoài bảng `ALERT_TYPE_ALIAS` cho firmware cũ.
7. Can thiệp tay:
   - Bơm ON tối đa 30 phút.
   - Phải xác nhận (thiếu xác nhận thì 409) khi zone đang có `SENSOR_FAULT`, `RS485_BUS_FAILURE` hoặc `MISTING_INEFFECTIVE`.
   - Mỗi relay có hạn riêng.
   - Lệnh quá 60 giây kể từ lúc phát thì không áp dụng.
8. Trạng thái sức khỏe:
   - `current_status` luôn tính lại theo dữ liệu.
   - `evaluation_snapshot` lưu theo từng lượt chấm, không bao giờ đổi.
   - Môi trường và đàn chim là nguồn bắt buộc; không khí và tiếng ồn là tuỳ chọn. Riêng nhà ở giai đoạn `ATTRACTING`: không đánh giá chỉ số đàn và không coi là thiếu dữ liệu, lý do ghi "attracting stage" (BR-46, từ 09/11/2026).
   - Mưa chỉ hạ `ACTION` → `WATCH` khi nguồn quyết định đúng là đàn chim + tiếng ồn.
   - Cảnh báo tiếng ồn đã `DISMISSED` không tính.
9. `THRESHOLD_BREACH` cho cả 5 chỉ số: nhiệt độ/độ ẩm phải ngoài ngưỡng 10 phút, ánh sáng/NH3/CO2 phải ngoài ngưỡng 5 phút.

## 0. Phân công và cách làm song song

### 0.1 Ai làm gì

| Người | Vai trò | Phần sở hữu (Ownership Map, Design Brief §8) | Workflow sở hữu | Tính năng sở hữu |
|---|---|---|---|---|
| **Bảo** (leader) | Firmware, AI, backend, tài liệu | Firmware + MQTT, bù thời tiết; AI pipeline; backend MQTT, đếm chim, push FCM, đo dòng, tri thức (profile, luật khuyến nghị), tổng quan và so sánh nhà, chu kỳ thu hoạch; bộ giả lập; staging; tài liệu, tag; NFR-06, 09 | WF-01, 03 | F-01, 02, 03, 04, 09, 10, 11, 12, 26 |
| **Kiệt** | Backend, firmware | Backend thiết bị, tài khoản, cảnh báo, chuyên gia, sức khỏe ngày; backend vận hành (Farm Technician, định tuyến, Work Order, bảo trì); firmware tự chẩn đoán; NFR-15 | WF-05 | F-05, 06, 08, 23, 24; phụ F-18, 19 |
| **Len** | Mobile — Farm Owner và Farm Technician | App mobile của Farm Owner (đăng nhập, push, dashboard, cảnh báo, can thiệp tay, nhà/tầng, setup QR, trạng thái ngày, báo cáo, live stream HLS) và của Farm Technician (cảnh báo nhà được gán, Work Order, checklist, bảo trì, kiểm tra tại chỗ, chấm điểm ngày, vẽ vòng đếm, nhập thu hoạch); E2E các DS của mình; gán nhãn; NFR-02 | WF-02, 07 | F-07, 17, 25 |
| **Tuấn** | Web + mobile — Domain Expert, console thiết bị của Admin | Màn chuyên gia (web `/expert/*`, mobile): kiểm chứng, tinh chỉnh, profile, luật thời tiết và khuyến nghị, ngày lệch, kết luận mùa vụ; console thiết bị của Admin (G-20); E2E các DS của mình; gán nhãn | WF-04, 08 | F-13, 14, 15, 16, 27, 28 |
| **Nhi** | Web — Farm Owner + Admin | Web Farm Owner (dashboard, cảnh báo, thiết bị + can thiệp tay, nhà/tầng + in mã tầng, phân tích + dự báo, trạng thái ngày + chấm điểm, báo cáo, tổng quan và so sánh nhà, duyệt Work Order, kế hoạch bảo trì, quyết định khuyến nghị, áp profile, chu kỳ thu hoạch, vision); web Admin (in nhãn, gán kỹ thuật viên); cấu hình Playwright; E2E các DS của mình; gán nhãn; NFR-01, 13, 14 | WF-06 | F-20, 21, 22, 29 |

**Bảng trên theo BM04 (09/11/2026); số test case mỗi người tính ở BM04 §7 và Report 5 §5.** **Farm Owner chia theo nền tảng (03/11/2026):** Len làm toàn bộ app mobile của Farm Owner, Nhi làm toàn bộ web Farm Owner cùng web Admin. Hai bạn không sửa chung thư mục; màn nào cần cả web và mobile thì mỗi người làm phía của mình theo cùng một spec.

**Staging và tài liệu: cả team cùng làm, Bảo chịu trách nhiệm chính** (Report 2 RACI: Bảo A, mọi người R cho phần của mình). Phần của từng người ở staging ghi tại G-17; tài liệu: mỗi người viết phần workflow của mình trong Report 3 và Report 4 (AD, SM, mô tả luồng), hướng dẫn sử dụng màn của mình, kết quả test của mình trong Report 5 (qua `tc.py`) và khối cam kết cá nhân trong BM04; Bảo biên tập, giữ nhất quán, sinh Word/PDF, làm BM02 và gắn tag.

**Code backend chỉ do Bảo và Kiệt viết.** Len, Tuấn, Nhi không sửa `backend/`; công của họ ghi đúng phần họ làm: màn hình, test E2E, số đo NFR, dữ liệu gán nhãn, đề xuất API.

**Chủ tính năng** (Report 2 RACI: A cho tính năng, R cho phần giao diện) chịu trách nhiệm tính năng chạy đủ đầu cuối: đề xuất endpoint màn mình cần, kiểm tra API trả đúng, **chạy 3 test case cam kết và ghi kết quả** (Report 5 §5). Test tự động phía backend do người viết backend viết (Bảo hoặc Kiệt); Project Tracking §3 ghi PR của mọi người góp vào tính năng.

**Chủ workflow** viết điều kiện đầu và dữ liệu cần cho các kịch bản DS của mình (Phụ lục A2), viết **test E2E Playwright** cho các DS đó (`frontend/e2e/ds-xx.spec.ts`, FE_Design §13.17) và trình bày workflow ở Defense 1.1. Kiệt và Bảo viết seed theo điều kiện đó (G-17).

Việc không cần backend mà Len, Tuấn, Nhi nhận thêm (mục 3, mục 5):

- gán nhãn hộp `swiftlet` trên Roboflow và đếm tay clip cho NFR-09 (Bảo chia ngày quay, duyệt 20 khung đầu của mỗi người);
- đo NFR phía client trên staging: Nhi NFR-01, 13, 14; Len NFR-02 (7 NFR cam kết ở BM04: thêm Bảo NFR-06, 09 và Kiệt NFR-15);
- ảnh màn hình cho Report 4 §5 và hướng dẫn sử dụng phần màn của mình.

### 0.2 Quy tắc để không giẫm chân nhau

1. **Một gap một nhánh** (`feat/g05-breach-dwell`, `refactor/g01-enum-cleanup`…). Gap nhiều người làm (G-01, G-02) thì dùng **chung một nhánh**, mỗi người chỉ sửa file trong phần của mình, commit theo thứ tự ghi ở mục 0.3, một PR duy nhất do người đầu tiên mở.
2. **Hợp đồng API trước:** người làm giao diện ghi endpoint màn mình cần (đường dẫn, dữ liệu vào, ra) vào mô tả PR spec; người làm backend viết vào `docs/api/api-spec.yaml`, người làm giao diện duyệt, merge xong mới code hai phía theo spec. Trong lúc chờ backend, giao diện dùng dữ liệu giả đúng theo spec (FE_Design §7). Không tự đặt tên endpoint ở phía client.
3. **File dùng chung có một chủ:**

   | File | Chủ | Người khác |
   |---|---|---|
   | `backend/` | Kiệt, Bảo | Len, Tuấn, Nhi không sửa |
   | `docs/api/api-spec.yaml` | Kiệt (Bảo cho phần MQTT/stream) | Đề xuất trong PR spec |
   | `frontend/playwright.config.ts`, `frontend/e2e/` | Nhi lập cấu hình (PR E2E đầu tiên) | Mỗi người file DS của mình |
   | `backend/src/types/domain.types.ts`, `frontend/src/types/`, `mobile/src/types/` | Chỉ sửa trong PR G-01 | Sau G-01 thêm kiểu mới trong PR của gap đó |
   | `frontend/src/constants/roles.ts`, dòng `RequireRole` trong `routes/*.tsx`, sidebar các layout | Nhi (PR ma trận quyền G-15) | Không sửa nhóm quyền trong PR khác |
   | `frontend/src/routes/farm-owner.routes.tsx`, `pages/farm-owner/`, `components/features/farm-owner/` | Nhi | Len duyệt khi đổi hành vi chung với mobile |
   | `routes/expert.routes.tsx`, `pages/expert/` (sau đổi `domain-expert/`), `routes/technician.routes.tsx`, `pages/technician/` | Tuấn | — |
   | `routes/admin.routes.tsx`, `pages/admin/`, `pages/auth/` | Nhi | — |
   | `mobile/src/` (app, components, hooks, services, stores, constants) | Len | Tuấn thêm màn chuyên gia trong thư mục của mình |
   | `docs/reports/*` | Bảo duyệt mọi PR tài liệu | Mỗi người sửa phần workflow của mình (Report 3, 4), dòng gap của mình ở Tracking §6 và `report5/tc.py` |
   | File sinh ra: Word trong `docs/reports/`, `report5-test.md` | Chỉ Bảo sinh lại | Không sửa tay |
4. **Thứ tự phụ thuộc** (gap sau chỉ bắt đầu khi gap trước đã merge): G-01 → mọi gap; G-02 P0 → G-16 bước 1; spec G-03/G-04 → web G-03/G-04; G-07 → G-06 phần lệnh, G-08 → G-09 tiến trình setup; G-03 (`DISMISSED`) → G-11 tính tiếng ồn; G-15 ma trận quyền → các màn mới của web; G-10 backend → push trên mobile. Gán nhãn và đếm clip không phụ thuộc gì: làm trong những ngày chờ API.
5. Rebase lên `develop` mỗi sáng; PR nhỏ, merge sớm; ai sửa file của người khác thì nhờ chủ file duyệt.

### 0.3 Trước tag `review-2` — từng người làm gì, theo thứ tự

Chỉ có 2 PR code và phần hồ sơ. Mỗi bước xong mới sang bước sau của cùng PR.

**PR A — G-01, nhánh `refactor/g01-enum-cleanup` (Kiệt mở PR, Bảo duyệt và merge):**

1. **[x] Kiệt:** backend `domain.types.ts`, model, service, `ALERT_TYPE_ALIAS`, nhánh `DEGRADED` ở `device.service.ts`, migration `migrate:alert-types` + test, `api-spec.yaml` (enum), `npm run db:script`; firmware gửi tên mới, `reset_reason`, bump `FIRMWARE_VERSION`, `pio test -e native`. — **Xong 28/10** (backend `31e85d2`, firmware 1.5.0 `70e5ff3`; `pio test -e native` chạy ở CI vì máy Kiệt chưa có g++)
2. **[x] Len:** `frontend/src/types/` (alert, device, auth), nhãn i18n, gỡ `heating` ở `ControlSubsystemPanel`, `dashboardMetrics`, `deviceInventory` (+ test), gỡ Zalo/SMS ở `SettingsPage.tsx`, `auth.types.ts`, `en.ts`. — **Xong 29/10** (28/10 Tuấn làm phần chính theo uỷ quyền, `c54f050`; 29/10 Len làm lại phần Farm Owner, `2839abc`, `dff99d3`: `zoneComponents` đổi `PUMP_DRY` → `MISTING_INEFFECTIVE` và bỏ qua cảnh báo `DISMISSED`, `HarvestStatus` bỏ `ARCHIVED`, bỏ `heating` khỏi test và comment, bỏ nhãn mất điện/thiên địch và dòng Zalo/SMS thừa ở `en.ts`, sửa nhãn "Phun sương"; lint+tsc+vitest: 0 error, 108 pass, build xanh)
3. **[x] Tuấn:** gỡ `heating` ở `ExpertControlPanel`, nhãn predator và nhãn tên cảnh báo cũ trong màn chuyên gia và Technician. — **Xong 28/10** (ESLint 0 w, tsc exit 0, vitest 106/106)
4. **[x] Nhi:** `mobile/src/types/` (enum, bỏ `zalo`/`sms`, `heating`, `ERROR`/`DEGRADED`) và `src/utils/label.utils.ts`. — **Xong 28/10**, chuyển sang `mobile/src/` ngày 29/10 khi gỡ xung đột với PR #114
5. **[x] Kiệt** chạy lint/typecheck/test cả 4 module rồi mở PR. — *Kiểm tra xong 29/10: backend lint + tsc + 524/524 test; web lint + tsc + vitest 108/108 + build; mobile lint + typecheck + jest 18/18 (chạy lại sau khi gộp PR #114, cấu trúc `mobile/src`); firmware `pio test -e native` để CI chạy (máy Kiệt chưa có g++). Kèm sửa chữ "phún sương" → "phun sương" ở 6 file màn chuyên gia (Tuấn duyệt).* — **PR #113 đã merge** (`dce0700`)

**PR B — phần P0 của G-02, nhánh `refactor/g02-invitation-accounts` (Kiệt mở PR, Bảo duyệt):**

1. **[x] Kiệt — spec trước** (commit đầu, Nhi duyệt): bỏ `/auth/register`, `/auth/otp/send`, `/auth/otp/verify`; thêm `POST /invitations/{token}/create-account` (công khai, body `full_name`, `password`; e-mail và role lấy từ lời mời; 201; lời mời hết hạn hoặc đã dùng → 409, token sai → 404). — **Xong 29/10** (`59b39d2`, bổ sung schema `GET /invitations/{token}` theo góp ý của Nhi)
2. **[x] Kiệt — backend:** bỏ `registerUser`, `sendOtp`, `verifyOtp`, controller, `otp_code`/`otp_expires` (migration `$unset`); thêm endpoint mới, đánh dấu lời mời `ACCEPTED`; đổi tên `otpSendLimiter`; test 404 cho 3 route cũ và test endpoint mới. — **Xong 29/10** (đổi tên `otpSendLimiter` → `passwordResetLimiter`; migration `migrate:remove-otp-login`; lint + tsc + 531/531 test)
3. **[x] Nhi — web:** xoá `RegisterPage`, route `/register`, link "Đăng ký" ở `LoginPage`, `authApi.register`, mutation `register`, `RegisterRequest`; `InvitationPage` có form tên + mật khẩu gọi endpoint mới; bỏ kiểu `salesAssignment` còn sót trong `invitations.api.ts`. — **Xong 30/10** (`13073b5`; tạo xong chuyển `/login?email=…`, `LoginPage` điền sẵn email; lint + tsc + vitest 108/108 + build)
4. **[x] Nhi — mobile:** xoá `(auth)/register.tsx`, `AUTH_REGISTER`, `AUTH_OTP_SEND`, `AUTH_OTP_VERIFY`, `register`, `sendOtp`, `verifyOtp`. — **Xong 30/10** (`5402753`; màn đăng ký, `AUTH_REGISTER`, `register` đã bỏ ở PR #114; lint + typecheck + jest 18/18)

**Hồ sơ (song song với 2 PR):**

| Người | Việc |
|---|---|
| Mỗi người | Điền PR tiêu biểu của mình vào Design Brief §8 và Project Tracking §3 (gửi Bảo); đọc lại code của phần mình sở hữu, sơ đồ AD/SM của workflow mình, chuẩn bị trả lời "nếu… thì sao" (Review 2, mục 5 hướng dẫn). Chủ tính năng và chủ quyết định (BM01 §3) không viết backend vẫn phải mở được và giải thích luồng route → service → model của tính năng, quyết định đó: Len F-07, 17; Tuấn F-13–16, D3; Nhi F-20–22, D5 |
| Kiệt | Ô `[TEAM]` Report 4 về phiên bản mạch; ghi phần firmware đã thử trên board vào `firmware/README.md` nếu có |
| Bảo | Mọi ô `[TEAM]` còn lại (mục 2); sinh lại Word; chạy CI tay → gắn tag → sinh Report 5 từ artifact → BM02 → PDF (mục 1) |

---

## 1. Hồ sơ Review 2

| | Việc | Ưu tiên | Ghi chú |
|---|---|:---:|---|
| [x] | Đồng bộ **cấu trúc** phiếu v3, BM03, SRS, SDD, BM01, Tracking, Report 5 theo các quyết định trên (chưa phải baseline cuối: còn G-01, G-02, `[TEAM]`, CI trên tag, BM02) | P0-Tag | 26/10/2026 |
| [x] | Sinh lại Word: `tools/make_registration_v3.py`, `make_bm03.py`, `make_bm01.py`; BM01 mục 0–8 = 4 trang (đo bằng Word 26/10) | P0-Tag | Sinh lại và đo lại sau khi điền `[TEAM]` |
| [x] | Điền các ô `[TEAM]` (mục 2) | P0-Tag | 03/11/2026; còn các ô điền tay trong phiếu Word |
| [x] | PR code nhỏ **G-01** (enum + dọn phạm vi) và phần P0 của **G-02** (bỏ đăng ký công khai, bỏ đăng nhập OTP, thay luồng tạo tài khoản từ lời mời) merge trước khi gắn tag | P0-Tag | Mục 4 — G-01 PR #113, G-02 PR #116 đã merge |
| [x] | Mở PR nhánh tài liệu vào `develop` | P0-Tag | PR #108, #109, #111 đã merge |
| [x] | Chạy CI đủ mọi module trên commit cuối của `develop` (Actions → CI → *Run workflow*); xanh thì gắn tag `review-2` **đúng commit đó** (push tag chạy CI lần nữa, không phải dời tag). Tải 3 artifact của lần chạy trên tag (`backend-jest-results`, `firmware-pio-junit`, `ai-pipeline-pytest-junit`), rồi `python docs/reports/report5/gen_report5.py docs/reports/report5/template.md docs/reports/report5-test.md --jest jest-results.json --pio pio-junit.xml --pytest pytest-junit.xml`; ghi link lần chạy CI vào Report 5 §6 | P0-Tag | CI đã có trigger tag `review-*`, chạy tay và artifact (26/10); **xong 04/11/2026**: tag `review-2` = `7d5e643b`, CI trên tag xanh (run 41801124931), Report 5 1.3.0 sinh từ artifact: 83/83 Pass |
| [x] | **BM02**: chạy prompt chuẩn trên tag, không sửa prompt, giữ nguyên kết quả; trả lời Fixed/Kept/Planned, mỗi điểm Planned ghi **một** người chịu trách nhiệm và hạn (gap nhiều người thì tách theo phần, như Tracking §6); điểm High Kept/Planned thêm vào BM01 §5 | P0-Nộp | Tắt Memory trước khi chạy; **xong 04/11/2026**: Claude Code (Opus 5.5) trên `7d5e643b`, 42 điểm (13 High, đều Planned), `bm02-self-review.md` + `tools/make_bm02.py`; BM01 §5 ghi các điểm High |
| [x] | Xuất PDF, đặt tên `SEP490_<Mã đề tài>_R2_<Tên hồ sơ>.pdf` (hướng dẫn mục 01, 03): `Registration` (phiếu v3 + BM03 trong một file), `Report1`…`Report5`, Project Tracking, `SelfReview` (BM02), `DesignBrief` (BM01, có link repo tag `review-2`) | P0-Nộp | Mermaid render sẵn; Bảo. **Xong 09/11/2026** (bộ PDF nộp Review 2); Report 3, Report 4, Project Tracking, SelfReview xuất lại 10/11 theo PR #147 |
| [x] | **Máy demo cho buổi review** (mục 07): một máy chạy được Iteration 1 từ tag (`docker compose up -d mongodb emqx`, backend, web), chạy được bộ test (`npm test`, `vitest run`, `pio test -e native`, `pytest`), mở sẵn repo, Design Brief và các sơ đồ Report 4 | P0-Nộp | Bảo chuẩn bị, Kiệt chạy thử trước 1 ngày. **Xong** (Bảo xác nhận 10/11/2026) |
| [x] | **Diễn tập phần 2 và 3** (mục 07): trình bày 5 quyết định (mỗi chủ quyết định tự nói), 3 rủi ro, các điểm Kept/Planned của BM02; tập phân tích tác động của tình huống thay đổi trên sơ đồ và code — thêm một role, thêm một trạng thái cho Alert hoặc Device, Telegram/FCM/Open-Meteo ngừng hoạt động, tải tăng 10 lần — chỉ ra thực thể, trạng thái, luồng, API, test nào đổi | P0-Nộp | Cả team, ít nhất 1 buổi. **Xong** (Bảo xác nhận 10/11/2026) |
| [x] | **Diễn tập phần 5** (xác minh sở hữu): từng người mở code phần mình trong BM01 §8, giải thích, chạy test của mình, trả lời 2–3 câu "nếu… thì sao" do người khác hỏi | P0-Nộp | Cả team; tất cả phải có mặt ở buổi review. **Xong** (Bảo xác nhận 10/11/2026) |
| [x] | Xoá SRS nội bộ cũ `SwiftletCare_SRS.md` (09/11/2026; còn trong lịch sử git) | P2 | |

**Ngưỡng Defense 1.1** (không phải điều kiện nộp Review 2): 100 % workflow chạy end-to-end trên staging · ≥ 90 % test đạt · ≥ 50 % test tự động trong CI · không còn defect Critical/High.

**BM04 (sau buổi review, hướng dẫn mục 08):** mỗi tính năng một chủ, mỗi workflow một chủ (đúng như BM01 §8, A1); mỗi test case tính cho **một** người — chủ tính năng/workflow theo Report 5 §5, không tính cho người viết test; mỗi việc phải sửa gắn một workflow, **một** người, một hạn. Tổng theo workflow và tổng theo thành viên phải ra cùng con số.

## 2. Ô `[TEAM]` cần điền

**Đã điền hết trong các file Markdown ngày 03/11/2026** (mã đề tài FA26SE158, GVHD Nguyễn Văn Chiến và Trương Long, các mốc ngày, PR minh chứng, công cụ AI, cấu hình AI node, nguồn REF-9, REF-10, BR-07, số nhà yến Việt Nam). Còn lại:

- [ ] **Phiếu đăng ký (Word), các ô điền tay:** Class; Specialty (ES/IS/JS); "Kinds of person make registers"; bảng Supervisor (tên, điện thoại, e-mail, chức danh); ngày ký; số điện thoại (không đưa vào repo).
- [ ] **Theo dõi sau Review 2 (G-19):** người nuôi xác nhận mức sàn độ ẩm 75 % hay 80 % (BR-01); chọn nhà cung cấp VPS và tên miền khi dựng staging (G-17); phiên bản mạch khi làm board (G-13).

## 3. Việc thực tế ngoài code (G-19)

| | Việc | Ưu tiên |
|---|---|:---:|
| [x] | Train model v1 (YOLOv8n, YOLO11n, 03/11/2026); đếm tay trên clip đánh giá: lệch khoảng 10 %. |  |
| [ ] | Train model v2 1 lớp `swiftlet` trên frame khó (chim bay nhanh, lộ bụng, bay từ dưới lên), đo lại trên cùng ngày test và clip của v1 (NFR-09 ≤ 10 %). Roboflow → Colab → ONNX. Chia **train / val / test theo ngày quay trước khi trích frame**; augmentation chỉ cho train; ngày test không dùng để chỉnh tham số; 20 clip NFR-09 lấy từ ngày test, chưa từng dùng cho train hay val | P0-Demo |
| [ ] | **Len, Tuấn, Nhi:** gán nhãn hộp ≥ 200 khung mỗi điều kiện sáng cho tập test và phần train được giao, theo ngày quay Bảo chia (không trộn ngày train với ngày test) | P0-Demo |
| [ ] | **Len, Tuấn, Nhi:** đếm tay 20 clip 5 phút (10 ban ngày, 10 hồng ngoại), mỗi clip 2 người đếm, đối chiếu từng khung chỗ lệch | P0-Demo |
| [ ] | Đo NFR-04 trên PC thật với luồng 25 fps cả một phiên 90 phút. Không kịp thì giảm fps camera và **đo lại NFR-09 ở fps đó** | P0-Demo |
| [ ] | Đưa hệ thống vào nhà yến, chạy ≥ 7 ngày (NFR-08, NFR-11) và ≥ 14 ngày có chấm điểm (NFR-14) | P0-Demo |
| [ ] | Biên bản phỏng vấn 2–3 người nuôi: BR-01, BR-02, mức lệch BR-28, luật BR-29, mưa BR-30 (`docs/evidence-register.md` §7.2) | P0-Demo |
| [ ] | Ghi kết quả thử board thật vào `firmware/README.md`: mất mạng 30 phút, mất điện, watchdog, rút cảm biến, phun không tăng ẩm, RESTART, OTA, SHA sai, rollback | P0-Demo |
| [ ] | Kiểm tra cách đấu công tắc của nhà yến, viết cách chạy tay (Report 3 §8.1) | P1 |
| [ ] | Vẽ, in mạch có ADS1115 + 2 điện trở shunt đo dòng phun sương và quạt (tải demo một chiều, G-13) | P1 |
| [ ] | In nhãn QR cho board thật và mã QR từng tầng | P1 |
| [ ] | Camera (NFR-10 e): xác nhận luật lọc IP nguồn trên modem nhà yến chỉ cho IP tĩnh của nhà thành viên vào cổng 18554 (chuyển cổng thôi là chưa đủ); thử từ 4G và một mạng khác phải thất bại, AI node vẫn kéo được hình; lưu ảnh chụp luật + kết quả vào `docs/evidence-register.md` | P0-Demo |

## 4. Code theo gap

**Rà soát 18/11/2026** (sau PR #168–172; đối chiếu code `develop` với Report 3, Report 4 và hai file todo). Phần code còn thiếu:

- ~~Web (Nhi): màn Admin "Tạo Farm Owner", trang đổi mật khẩu tạm, ô nguồn khi Admin lưu ngưỡng mặc định~~ — xong, Bảo làm thay, PR #174.
- ~~Backend (Kiệt): G-14 và cột sản lượng của so sánh nhà (G-26)~~ — xong, Bảo làm thay, PR #175; chọn ảnh lô thu hoạch trên web: PR #177/#178.
- ~~Firmware (Bảo): G-13 đọc ADS1115, lưu mức học, gửi `ACTUATOR_FAULT`~~ — xong ở firmware 2.3.0 (PR #176), còn thử trên board rev B2.

Rà soát lại sau khi các PR trên merge (18/11/2026): backend và web còn hai việc, Bảo làm:
- giờ chạy và điện năng chỉ tính khi tải có dòng trên 50 % mức đã học (BR-45, G-22, G-25) — firmware 2.3.1 gửi mức đã học trong heartbeat; PR #179;
- nhãn "Giả lập" ở `/devices` của Admin, Farm Technician, Domain Expert và ở `/ota` (SYSTEM-FR-004) — nhánh `fix/simulated-labels-docs`, PR #180.

Rà soát lần 2 (18/11/2026, đối chiếu từng FR của Report 3 với code, route với `api-spec.yaml` (180/180 khớp) và nguồn test của Report 5) — Bảo làm ở nhánh `fix/review-1118-leftovers`:
- ~~ANALYTICS-FR-013: thời tiết ngoài trời chưa hiện cạnh số đo trong nhà~~ — `GET /analytics/env/summary` trả `outdoor`, biểu đồ môi trường trên web vẽ nét đứt và lượng mưa (mobile chưa);
- ~~job báo cáo tuần theo Zone cũ vẫn chạy và báo trùng với báo cáo tuần theo nhà~~ — bỏ job, thẻ báo cáo ở Phân tích đọc báo cáo tuần của nhà;
- ~~dữ liệu bịa trên web: bảng video sự kiện ở Vision, tên thiết bị con giả ("This data is FAKE"), dòng "Dữ liệu giả" ở thẻ tương quan, nhãn "Mock Fallback" ở màn phán quyết~~ — đã gỡ;
- ~~`tc.py` còn 4 case `todo-auto` dù test đã có (TC-F28-03, TC-ST 6.17, 6.18 × 2)~~ — trỏ sang test thật: 152 case tự động, 0 case phải viết thêm.

Còn lại không thuộc backend và web:
- Mobile (Len): mục lịch đếm theo mùa (F-14), nhãn "Giả lập" (SYSTEM-FR-004), giai đoạn nhà (F-28), chọn ảnh lô thu hoạch (G-14), thời tiết ngoài trời cạnh số đo trong nhà (ANALYTICS-FR-013, đọc `outdoor` của `GET /analytics/env/summary`); chạy thử trên máy thật và ảnh chụp cho các màn đã merge. *(Len, 19/11, nhánh `fix/mobile`: lịch đếm theo mùa xong (`8ad3bcdb`, mục "Lịch đếm chim" trong Cài đặt nhà thay ô "Sắp có"); giai đoạn nhà và nhãn "Giả lập" xong (`13e9b9f7`); còn chờ: chọn ảnh lô thu hoạch, thời tiết ngoài trời, chạy thử máy thật và ảnh chụp.)*
- Ngoài code: mục 3 (G-19), VPS và tên miền (G-17), project Firebase (G-10), 3 luật khuyến nghị thật (G-24).

Mỗi gap: tên ở Project Tracking §6, yêu cầu ở SRS, thiết kế ở SDD. Mỗi PR có test cho logic mới (backend [Bắt buộc], firmware [Bắt buộc] cho logic điều khiển/phát hiện).

### G-01 — Enum và dọn phạm vi (P0-Tag) — Kiệt, Len, Tuấn, Nhi (mục 0.3, PR A)

Một PR cho backend, web, mobile, firmware:

- [x] `AlertType`:
  - đổi `PUMP_DRY` → `MISTING_INEFFECTIVE`, `POWER_OUTAGE` → `UNEXPECTED_RESTART`;
  - thêm `CONFIG_MISMATCH`, `ACTUATOR_FAULT`;
  - bỏ `PREDATOR_DETECTED`.
  - *Backend `31e85d2`, web `c54f050`, mobile `9d17fbc` → `ab08455`.*
- [x] `AlertStatus`: thêm `DISMISSED`. *Cả 3 phía (chỉ thêm giá trị; luồng bác bỏ ở G-03).*
- [x] Ở 3 phía `backend/src/types/domain.types.ts`, `frontend/src/types/`, `mobile/src/types/`: bỏ `DeviceStatus` `ERROR`/`DEGRADED`, `HarvestStatus` `ARCHIVED`, trường `heating` trong `RelayStates`, Zalo/SMS trong tùy chọn thông báo (backend `user.model.ts`, `auth.service.ts`, `notification.service.ts`; web `SettingsPage.tsx`, `auth.types.ts`, `en.ts`). *Cả 3 phía: backend `31e85d2`, web `c54f050` + `dff99d3`, mobile `9d17fbc` (chuyển sang `mobile/src/` ở `ab08455`). Merge PR #113, 29/10/2026.*
- [x] Backend (`31e85d2`):
  - `ALERT_TYPE_ALIAS` nhận tên cũ từ firmware cũ (`PUMP_DRY`, `POWER_OUTAGE`, `BIRD_PANIC`);
  - `UNEXPECTED_RESTART` mang `details.reset_reason` lấy từ heartbeat; *code lưu ở `metadata.reset_reason` (lấy từ cảnh báo, thiếu thì từ heartbeat) — đổi `metadata` → `details` theo ERD làm ở G-14 (Tracking §6);*
  - bỏ các nhánh `DEGRADED` ở `device.service.ts` (lệnh từ xa và dời thiết bị chỉ khi `ONLINE`), sửa test `deviceOnboarding.test.ts` theo.
- [x] Firmware 1.5.0 (`70e5ff3`):
  - gửi tên mới;
  - `UNEXPECTED_RESTART` kèm `reset_reason` (`POWER_ON` | `WATCHDOG` | `BROWNOUT` | `CRASH`); *thêm: mất điện (`POWER_ON`) giờ được báo, trừ lần cấp điện đầu khi thiết bị chưa từng kết nối;*
  - không gửi sau RESTART/OTA chủ động;
  - bump `FIRMWARE_VERSION`.
- [x] Web/mobile (`c54f050`, `2839abc`, `dff99d3`, `9d17fbc`):
  - nhãn i18n mới;
  - gỡ `heating` khỏi `ExpertControlPanel`, `ControlSubsystemPanel`, `dashboardMetrics`, `deviceInventory` và test;
  - gỡ nhãn predator.
- [x] `migrate:alert-types` (đổi tên trong `alerts`, xoá cảnh báo predator, bỏ `heating`, map `ERROR`/`DEGRADED` → `ONLINE`, bỏ `ARCHIVED`, bỏ Zalo/SMS, bỏ `sla_hours` trong `systemsettings`) kèm test migration. (`31e85d2`)
- [x] Sau khi sửa: `api-spec.yaml`, `npm run db:script`. (`31e85d2`)

### G-02 — Tài khoản theo lời mời, không đăng ký công khai, không đăng nhập OTP — Kiệt (backend), Nhi (web, mobile)

**P0-Tag:** bỏ các endpoint công khai và thay luồng tạo tài khoản từ lời mời. **P1:** Admin tạo Farm Owner, gửi e-mail thật.

- [x] **P0-Tag — backend:** *(29/10, nhánh `refactor/g02-invitation-accounts`)*
  - bỏ `POST /auth/register` và `registerUser`;
  - bỏ luồng **đăng nhập không mật khẩu bằng OTP** (ngoài SRS: chỉ có AUTH-FR-002 đăng nhập bằng mật khẩu và AUTH-FR-009 đặt lại mật khẩu): `POST /auth/otp/send`, `POST /auth/otp/verify`, `sendOtp`/`verifyOtp` trong `auth.service.ts` và controller, các trường `otp_code`/`otp_expires` của `users` (migration `$unset`, `npm run db:script`);
  - thêm luồng tạo tài khoản từ link lời mời (e-mail và role lấy từ lời mời, người nhận chỉ đặt tên và mật khẩu) — hiện người được mời chưa có tài khoản đi qua `/auth/register` (`registerUser` tự nhận lời mời theo e-mail), bỏ route mà thiếu luồng này thì chuyên gia mới không vào được;
  - bỏ các endpoint cũ khỏi `api-spec.yaml` (kể cả dòng giới hạn tốc độ nhắc `/auth/register`, `/auth/otp/send`), thêm endpoint mới; `otpSendLimiter` chỉ còn cho `/auth/forgot-password`, đổi tên cho đúng;
  - test: `/auth/register`, `/auth/otp/send`, `/auth/otp/verify` trả 404; người được mời tạo tài khoản từ link có đúng e-mail và role; link hết hạn hoặc đã dùng bị từ chối.
- [x] **P0-Tag — web:**
  - xoá `pages/auth/RegisterPage.tsx`, route và import `/register` ở `routes/public.routes.tsx`, link "Đăng ký" trên `LoginPage.tsx`;
  - xoá `authApi.register` (`apis/auth/auth.api.ts`), mutation `register` trong `hooks/auth/useAuth.ts`, `RegisterRequest` (`types/auth.types.ts`) và các comment AUTH-FR-001;
  - `InvitationPage.tsx`: người chưa có tài khoản đặt tên và mật khẩu ngay trên trang lời mời, gọi endpoint mới, không điều hướng sang `/register`.
- [x] **P0-Tag — mobile:** xoá `app/(auth)/register.tsx`; xoá `AUTH_REGISTER`, `AUTH_OTP_SEND`, `AUTH_OTP_VERIFY` (`constants/api.ts`) và `register`, `sendOtp`, `verifyOtp` (`services/api/auth.ts`). *(Len, 14/12, nhánh `feat/mobile-web-parity`: đối chiếu quên mật khẩu và đặt mật khẩu mới với `api-spec.yaml` và backend; mật khẩu mới chặn ở máy theo đúng 8–72 ký tự ở cả hai form, như web)*
- [x] **P1 — Admin tạo Farm Owner:** *(backend: Kiệt, 17/11, nhánh `feat/g02-owner-account-email`: `POST /admin/farm-owners`, mật khẩu tạm 12 ký tự gửi qua e-mail, `must_change_password`, test quyền và 403 `PASSWORD_CHANGE_REQUIRED`. Còn web: màn Admin "Tạo Farm Owner" và trang đổi mật khẩu tạm trên web (Nhi))* `POST /admin/farm-owners` (mật khẩu tạm, đổi ở lần đăng nhập đầu, AUTH-FR-005c; từ G-20 Farm Technician vào bằng lời mời nên không còn tài khoản Technician tạo sẵn); màn Admin "Tạo Farm Owner"; test quyền và đổi mật khẩu lần đầu; sửa `api-spec.yaml`, `docs/database/` nếu đổi model. *(Web xong — Bảo làm thay Nhi, 18/11/2026, nhánh `feat/g02-web-owner-accounts`: nút "Tạo Farm Owner" ở tab Người dùng của `/users`, báo thư mật khẩu tạm đã gửi hay chưa; trang `/change-password`: đăng nhập bằng mật khẩu tạm thì vào thẳng trang này, route khác bị chặn, 403 `PASSWORD_CHANGE_REQUIRED` cũng đưa về đây; test E2E `admin-accounts.spec.ts`.)*
- [x] **P1 — e-mail thật** *(backend: Kiệt, 17/11, cùng nhánh: `mail.service` gửi lời mời, mã đặt lại, mật khẩu tạm qua SMTP bằng nodemailer, không ghi log mã hay mật khẩu; thiếu cấu hình SMTP thì bỏ qua và ghi cảnh báo; test bằng nodemailer giả. Còn: tài khoản SMTP trên staging và gửi thử tới hộp thư thật)* cho lời mời, mã đặt lại mật khẩu và mật khẩu tạm (SF-03 chạy end-to-end; hiện `auth.service.ts` chỉ `console.log` mã reset, `notification.service.ts#sendEmail` chỉ ghi log):
  - SMTP qua `nodemailer` (đã có trong dependencies), thông tin đăng nhập SMTP bằng biến môi trường, thêm vào `.env.example`;
  - không ghi log mật khẩu tạm, mã reset hay token lời mời;
  - không gửi OTP đăng nhập: luồng này bị bỏ ở trên vì không thuộc SRS;
  - link và mã hết hạn đúng Report 3 (lời mời 7 ngày, mã reset 15 phút);
  - test bằng adapter mail giả; trên staging gửi thử một lời mời, một mã reset và một mật khẩu tạm của tài khoản do Admin tạo tới hộp thư thật.

### G-03 — Vòng chuyên gia (P1) — Kiệt (backend), Tuấn (web)

- [x] `DISMISSED`: *(Kiệt, 30/10, `b738cf4` spec + `865102f` backend, nhánh `feat/g03-expert-loop`; `OPEN_STATUSES` gồm `DISMISSED` nên gộp trùng im lặng và tự đóng như cảnh báo mở; xác nhận đã xử lý cảnh báo `DISMISSED` → 409)*
  - lưu `previous_status`;
  - `REJECTED` bắt buộc ghi chú (422);
  - đổi sang `CONFIRMED` thì khôi phục trạng thái cũ và báo lại Farm Owner;
  - gộp trùng và tự đóng tính cả `DISMISSED`;
  - `DISMISSED` không gửi thông báo.
- [x] BR-22: farm chưa có chuyên gia thì Farm Owner ghi kết luận cảnh báo, sửa tham số phát hiện, vòng đếm, lịch đếm; thông báo cảnh báo suy luận chuyển cho Farm Owner. *(Kiệt, 30/10: kết luận cảnh báo, tham số phát hiện, mức giảm tỷ lệ chim về, vòng đếm, thông báo chờ kiểm chứng. **Kết luận báo cáo không mở cho Farm Owner**: BR-22 ghi "No conclusions are written without an expert" và EXPERT-FR-006 cho Farm Owner 403. Lịch đếm làm ở G-12)*
- [x] EXPERT-FR-009: *(Kiệt, 30/10; `actor_role` lấy từ ngữ cảnh request nên mọi audit đều có; thông báo chỉ trong ứng dụng, trỏ tới mục lịch sử)*
  - `notifyUser` cho mọi Farm Owner ở mỗi quyết định của chuyên gia;
  - `audit_logs` thêm `farm_id`, `actor_role`;
  - `GET /expert-activity?farmId=` đọc từ audit log.
- [x] ALERT-FR-014: endpoint gói bằng chứng của cảnh báo suy luận (thiếu dữ liệu thì báo "missing", không phải 0). *(Kiệt, 30/10: `GET /alerts/{id}/evidence`, kèm kết luận trước cùng loại cùng nơi theo EXPERT-FR-003)*
- [x] Web: hiện `DISMISSED`, ai bác bỏ và lý do; màn bằng chứng; lịch sử hoạt động. *(Tuấn, 02/11: hiển thị trạng thái DISMISSED, previous_status, ai bác bỏ và lý do; kết nối GET /alerts/{id}/evidence với chỉ báo missing và 10 kết luận tiền lệ; màn lịch sử hoạt động GET /expert-activity; lint + tsc + vitest 195/195 + build xanh)*
- [x] Sửa theo review PR #117 *(Kiệt, 01/11)*:
  - `EARLIER_VERDICTS_LIMIT` (10 kết luận trước) ghi vào Report 3 §4.5 và Report 4 §5.5 *(`c14a8c7`)*;
  - BR-22 chỉ tính chuyên gia còn hoạt động: chuyên gia bị khoá thì Farm Owner làm thay và nhận thông báo chờ kiểm chứng *(`688a604`)*;
  - `HEALTH_REPORT_CONCLUDED` có `house_id` nên lọc được theo nhà ở `/expert-activity` *(`536f23c`)*.

### G-04 — Mục duyệt và đề xuất hệ số (P1) — Kiệt (backend), Tuấn (màn chuyên gia & nút Farm Owner)

- [x] Collection `parameterreviews`, `coefficientproposals` theo SDD 6.1; route accept/revert/adjust, submit/approve/reject; thông báo hai chiều; Farm Owner áp gợi ý trực tiếp khi farm có chuyên gia → 403. *(Kiệt, 30/10, `cad151d` spec + `b8070bc` backend, nhánh `feat/g04-review-proposals` tạo từ nhánh G-03; "adjust" không có route riêng: chuyên gia sửa cùng nhóm tham số thì mục đóng `ADJUSTED` (EXPERT-FR-010); áp gợi ý trực tiếp: `POST /farms/zones/{zoneId}/fuzzy-tuning/apply-suggestion`)*
- [x] Web: màn duyệt cho chuyên gia, nút "gửi chuyên gia" cho Farm Owner. *(Tuấn, 02/11: màn duyệt thay đổi tham số GET /expert-activity/reviews, chấp thuận / hoàn nguyên; màn duyệt đề xuất hệ số mờ GET /expert-activity/proposals, duyệt / từ chối bắt buộc lý do; tích hợp Bento hàng đợi & tuning; hoàn thiện nút "Gửi chuyên gia duyệt" / "Áp dụng gợi ý" ở FuzzyTuningModal; vitest 210/210 + tsc xanh. **Lưu ý**: Phần task của Len về nút Farm Owner đã do Tuấn thực hiện luôn trong G-04 để khép kín luồng BR-22)*
- [x] Sửa theo review PR #119 *(Kiệt, 01/11, `df41db9` spec + `9ead2ba` backend; mục chặn merge là hằng số của G-03, đã sửa ở #117)*:
  - hoàn lại: đóng mục trước rồi mới áp, áp lỗi thì mở lại mục;
  - duyệt đề xuất: áp lỗi thì đề xuất về lại `PROPOSED`;
  - mỗi Zone chỉ 1 đề xuất `PROPOSED` (unique index), gửi 2 lần cùng lúc thì cái mới nhất thắng;
  - 2 lần sửa đầu tiên cùng lúc của Farm Owner: mục duyệt giữ giá trị mới nhất;
  - mọi lần sửa hệ số (cả Farm Owner) đều làm đề xuất đang chờ `SUPERSEDED` (Report 3 EXPERT-FR-011, §6.11);
  - `/expert-activity`: 1 quyết định 1 dòng.

### G-05 — Vượt ngưỡng có thời gian chờ (P1) — Kiệt; Len hiện chi tiết cảnh báo ở màn Farm Owner

- [x] `telemetry.service.ts`: *(Kiệt, 31/10, `ea27558` spec + `aded604` backend, nhánh `feat/g05-breach-dwell` tạo từ nhánh G-04; quãng chờ tính ở `utils/breachDwell.util.ts`; số đo thiếu không bắt đầu, không cắt quãng chờ; cảnh báo đang mở được gia hạn khi chỉ số còn ngoài ngưỡng để BR-16 đóng đúng; `details` có cả `reset_reason` của `UNEXPECTED_RESTART`)*
  - giữ thời điểm bắt đầu vượt ngưỡng theo `(node, metric, direction)`;
  - chỉ tạo `THRESHOLD_BREACH` khi vượt liên tục `BREACH_DWELL_MS`: 10 phút cho nhiệt độ/độ ẩm, 5 phút cho ánh sáng/NH3/CO2;
  - mẫu stale không tính;
  - `details = {metric, observed, threshold, direction, started_at}`.
- [x] Test `thresholdBreach.test.ts` (TC-F07-02): 9 phút không có cảnh báo, 10 phút có 1 cảnh báo. *(kèm `tests/unit/utils/breachDwell.util.test.ts`)*
- [x] Đóng defect DF-6. *(Project Tracking §5: Closed 31/10)*
- [x] **Len — web:** hiện chi tiết cảnh báo vượt ngưỡng ở màn Farm Owner. *(Nhi làm thay theo nhờ của Len, 03/11, `1d5832f`, `df863c3`, `3b62706`, nhánh `feat/g05-breach-dwell`: `alerts.details` vào kiểu `Alert`; `alertBreach()` ở `lib/helpers.ts` ưu tiên `details`, cảnh báo cũ lấy `metadata.breaches`; bảng nhật ký cảnh báo ở Dashboard dùng đúng chỉ số đã đủ thời gian chờ, cột ngưỡng ghi "tối đa / tối thiểu" thay cho dấu `<`; trang `/alerts` hiện "Nhiệt độ 35,2 °C · vượt ngưỡng trên 33 °C · liên tục từ …" và lý do khởi động lại; có sửa `dashboardMetrics.ts`, `SensorAlertLogTable.tsx`, `dashboard.i18n.ts` của Len — Len duyệt, `TechnicianAlertsPage.tsx` của Tuấn — Tuấn duyệt)*
- [x] Sửa theo review PR #122 *(Kiệt, 02/11, `779e994` spec + `35c03c6` backend; mục chặn merge là hằng số của G-03, đã sửa ở #117)*:
  - thiết bị im lặng quá 30 giây (ngưỡng mất kết nối BR-10) thì quãng chờ đếm lại từ mẫu tiếp theo (BR-34, Report 3 ALERT-FR-012);
  - cảnh báo đang mở chỉ được giữ sống bởi chính chỉ số nó báo (`metadata.metrics`), chỉ số khác vừa vượt không giữ (BR-16);
  - quãng chờ không xoá khi gỡ node hoặc đổi ngưỡng: rò nhỏ, tự hết, Bảo đã chấp nhận.

### G-06 — Can thiệp tay (P1) — Kiệt (backend), Bảo (firmware, trong G-07), Nhi (web), Len (mobile)

- [x] Backend phần 1: *(Kiệt, 31/10, `50468cb` spec + `fae12fe` backend, nhánh `feat/g06-manual-override` tạo từ nhánh G-05)*
  - `MAX_PUMP_ON_OVERRIDE_MS` = 30 phút (422);
  - đang có `SENSOR_FAULT`/`RS485_BUS_FAILURE`/`MISTING_INEFFECTIVE` mà thiếu `confirmed: true` thì 409 *(`CONFIRMATION_REQUIRED`, `error.details` liệt kê cảnh báo)*;
  - `relay_override_logs.alert_confirmed`;
  - huỷ theo relay hoặc tất cả *(`DELETE …/relay-override?relayName=`)*.
- [x] Backend phần 2 *(Kiệt, 06/11, `7da3879` spec + `6c1b116` backend + `52c84bd` firmware, nhánh `feat/g06-manual-override`; Bảo chuyển G-07 cho Kiệt nên phần firmware của G-06 do Kiệt làm luôn)*:
  - `sensornodes.relays` có hạn riêng từng relay (`overrideExpiry.job.ts` theo relay); `control_mode`, `override_expiry` giữ làm bản tóm tắt cho màn hình, gộp hẳn ở G-14.
- [x] Firmware: hạn theo từng relay (BR-20, `pid/RelayOverride`); `clear_override` đọc `relayName`; test native. *(Kiệt, 06/11, `52c84bd`, firmware 1.6.0 — **chưa thử trên board thật**)*
- [x] Lệnh có `commandId`, `issuedAt` (BR-35). *(Kiệt, 06/11, `6c1b116` + `52c84bd`: backend gắn cho lệnh relay, audio, RESTART, OTA; firmware `mqtt/CommandFilter` nhớ 16 mã, bỏ lệnh relay, audio, RESTART trễ quá 60 giây. Còn lại cho G-07: chuyển sang topic `cmd`, lưu mã RESTART/OTA vào NVS, bắt buộc có `commandId`)*
- [x] **Len — web:** giới hạn bơm 30 phút và hộp xác nhận liệt kê cảnh báo đang mở trước khi bật bơm. *(Nhi làm thay theo nhờ của Len, 03/11, `eab3be5`, nhánh `feat/g06-manual-override`: nút bật phun sương chạy tối đa 30 phút dù chọn thời hạn dài hơn (BR-08), quạt, loa và tắt bơm vẫn theo thời hạn đã chọn; 409 `CONFIRMATION_REQUIRED` mở popup liệt kê cảnh báo, "Vẫn bật bơm" gửi lại với `confirmed: true`; `ScadaNodeCard.tsx`, `scada.constants.ts`, `scadaRelay.ts`, `dashboard.i18n.ts` của Len — Len duyệt)*
- [x] **Len — web:** huỷ từng relay (`DELETE …/relay-override?relayName=`). *(Nhi làm thay theo nhờ của Len, 03/11, nhánh `feat/g06-manual-override`: relay đang can thiệp tay lấy từ lịch sử can thiệp còn mở (`ended_at` trống), dòng relay đó có nút "Về tự động"; firmware chưa đọc `relayName` thì thiết bị vẫn trả mọi relay về tự động cho tới Backend phần 2 + G-07; `ScadaNodeCard.tsx`, `useAnalytics.ts`, `FarmOwnerScadaPage.tsx` của Len — Len duyệt)*
- [x] **Len — mobile:** giới hạn bơm 30 phút và hộp xác nhận như web. *(Len, 03/11, nhánh `feat/g06-manual-override` — merge nền mobile `feat/mobile-farmowner-farm` vào vì `RelayControlSheet.tsx` chưa có trên `develop`: giới hạn bật bơm 1–30 phút (BR-08) giữ nguyên; sửa lỗi chỉ xét cảnh báo `ACTIVE` — hook `usePumpBlockingAlerts` lấy `SENSOR_FAULT`/`RS485_BUS_FAILURE`/`MISTING_INEFFECTIVE` cả `ACTIVE` lẫn `ACKNOWLEDGED`, tải mới mỗi lần mở sheet, lỗi thì khoá nút và có "Thử lại"; hộp xác nhận liệt kê từng cảnh báo kèm trạng thái và thời lượng; "Vẫn bật bơm" gửi `confirmed: true` (`useControlRelay`, `deviceApi.controlRelay`); 409 `CONFIRMATION_REQUIRED` đọc `error.details` bằng `parseConfirmationAlerts` rồi hỏi lại; câu lỗi riêng 422/403/409; nút "Về tự động" ở Trang chủ hỏi xác nhận. Còn lại ở mobile: huỷ từng relay và hiện `alert_confirmed` trong lịch sử — ghi ở Known debt `mobile/CLAUDE.md`)*
- [x] **Len — mobile:** hạn và huỷ theo từng relay (BR-20, ENV-FR-018/019). *(Len, 10/11, nhánh `feat/mobile-farmowner-farm`: mỗi dòng relay ở Màn B có nút gạt BẬT/TẮT gửi ngay 30 phút mặc định (bơm tối đa 30 phút, TẮT hỏi lại, bật bơm hỏi theo 409), chế độ và giờ tự về AUTO đọc `relays[relay]`, nút "Về AUTO" riêng gửi `relayName`, "Về AUTO tất cả" khi từ 2 relay; dải ở Trang chủ chỉ trả relay đó; lịch sử hiện `alert_confirmed`; `hooks/device/useRelayCommand.ts` dùng chung cho sheet và nút gạt)*
- [x] Test TC-F17-02 *(`relayCommand.test.ts`, Kiệt 31/10, `fae12fe`)*.
- [x] Test TC-ST "MANUAL → MANUAL". *(06/11, `relayCommand.test.ts` + `test_relay_override`, backend 615/615)*
- [x] Sửa theo review PR #124 *(Kiệt, 02/11, `37f61a2` spec + `c3d3ff8` backend)*: huỷ 1 relay không đang can thiệp tay thì không gửi lệnh, không ghi audit (200, như khi thiết bị AUTO). Góp ý còn lại không sửa code: web `ScadaNodeCard.tsx` cần giới hạn bơm 30 phút và hộp xác nhận (dòng Web/mobile ở trên, Len) trước khi G-06 lên staging.
- [x] Sửa theo review PR #124 lần 3 *(Kiệt, 09/11, `00c1308` ghim `espressif32@6.9.0` + `9d746bb` backend + commit tài liệu này)*: `pio run -e esp32dev` build được, test native `test_relay_override`, `test_command_filter`, `test_remote_command` đạt; `npm run migrate:relay-overrides` đặt hạn từng relay cho controller đang MANUAL từ trước phần 2; 6 kiểm tra firmware 1.6.0 còn nợ trên board ghi ở `firmware/README.md`.

### G-07 — MQTT theo thiết bị (P1, PR lớn nhất) — Kiệt (Bảo chuyển giao)

Một PR cho firmware, backend, AI node và deploy. *(Kiệt, 07/11, nhánh `feat/g07-mqtt-per-device`, chồng lên G-06, **đã merge PR #137 ngày 10/11/2026**: `0597e9b` spec + `43d93f7` backend + `fdf77eb` firmware + `f838870` AI node + `551976d` broker, `ee3a8b0` ghim `espressif32`; EMQX thật đạt 8/8 kiểm tra NFR-10 (d), backend 629/629, `esp32dev` và `esp32prod` build được)* **Còn phải làm: thử trên bàn với 2 controller + AI node trước khi lên staging (danh sách kiểm tra 2.0.0 ở `firmware/README.md`), màn kho thiết bị hiện `broker_secret` một lần (web, Nhi, sau khi merge).** `config_version` để G-08. Script có sẵn: `npm run mqtt:isolation`.

- [x] Kho thiết bị: khi thêm thiết bị, sinh broker secret (trả một lần như activation key, lưu hash `broker_secret_hash`); thu hồi thì EMQX từ chối.
- [x] Backend:
  - `POST /internal/mqtt-auth` cho EMQX HTTP authentication;
  - service account của backend;
  - subscribe `swiftletcare/dev/+/…` với `clean: false`, QoS 1;
  - payload có `deviceId` khác topic thì bỏ;
  - không ingest retained.
- [x] EMQX: file authz một luật `swiftletcare/dev/${username}/#` + service account; tắt anonymous.
- [x] Topic:
  - lên (thiết bị → cloud): `telemetry` (0), `telemetry/buffered` (1), `heartbeat` (0), `relay/status` (1, kèm `commandId`), `alert` (1, kèm `eventId`), `vision/bird-count` (1), `vision/alert` (1);
  - xuống (cloud → thiết bị): `config` (retained, có `config_version`), `cmd` (envelope `commandId`, `type`, `issuedAt`).
- [x] Backend:
  - alert theo `eventId` (unique một phần `node_id + event_id`);
  - telemetry buffered unique `node_id + timestamp`;
  - bỏ `config/reassign` và `recordHeartbeat` sửa topic;
  - dời zone chỉ đổi DB và publish lại `config`.
- [x] Firmware:
  - thay PubSubClient bằng `esp-mqtt` (`mqtt_client.h`), TLS với CA (ISRG Root X1), cổng 8883, user = device ID, password = secret flash cùng ID (NVS);
  - hàng đợi alert trong NVS, xoá khi có PUBACK;
  - buffer flash xoá khi có PUBACK;
  - nhớ 16 `commandId` gần nhất, RESTART/OTA lưu NVS;
  - bỏ lệnh RELAY/AUDIO/RESTART cũ hơn 60 giây (cần NTP);
  - OTA bỏ `setInsecure()`, dùng CA;
  - test native cho bộ lọc lệnh trùng/cũ.
- [x] AI node: topic theo thiết bị, credential riêng, heartbeat có `fps` và `model_version`; đọc ring từ `config` retained.
- [x] Cập nhật quy tắc MQTT ở `CLAUDE.md` gốc, `backend/CLAUDE.md`, `firmware/CLAUDE.md`, `ai-pipeline/CLAUDE.md`; bỏ câu "current code".
- [ ] Đóng DF-4. *(khi G-07 merge và đã thử trên board)*
- [x] Test NFR-10 (d): script thử publish sang topic thiết bị khác thì bị từ chối. *(Kiệt, `npm run mqtt:isolation` trong `43d93f7`; chạy trên EMQX thật trong Docker 08/11: 8/8 lần thử chéo bị từ chối — publish, subscribe sang thiết bị khác, tài khoản sai mật khẩu, tài khoản đã thu hồi. Script cần EMQX thật nên không chạy trong CI; chạy lại trên staging, G-17)*

### G-08 — Phiên bản cấu hình (P1) — Bảo

*(Bảo, 12/11/2026, nhánh `feat/g08-config-version`, PR #150: backend + firmware 2.1.0; backend 673/673 test, `pio test -e native` 76/76, `esp32dev` và `esp32prod` build được; **chưa thử trên board**, danh sách kiểm tra 2.1.0 ở `firmware/README.md`. Phiên bản là giây Unix luôn lớn hơn bản trước của Zone, để controller dời sang Zone khác không bị coi là đã áp vì trùng số; heartbeat gửi `appliedConfigVersion` như các trường heartbeat khác, SDD 2.2.2 ghi theo. Màn hiện trạng thái đồng bộ là việc của G-09 (Nhi, Len).)*

- [x] `zones.config_version` tăng mỗi lần đổi ngưỡng, hệ số hoặc tham số phát hiện; `config` retained mang version; heartbeat báo `applied_config_version`; job `configSync` publish lại khi còn version cũ, quá 3 heartbeat lúc online thì `CONFIG_MISMATCH`; firmware cũ không báo version thì `UNKNOWN`.
- [x] Trạng thái theo SM-12 mới (SRS 4.2.1 §6.12, BM02 ST-03): controller mới đăng ký bắt đầu ở `PENDING` (FARM-FR-012), không phải `APPLIED`; `UNKNOWN` về `APPLIED` khi heartbeat báo đúng version hiện tại, về `PENDING` khi báo version cũ.
- [x] API trả trạng thái đồng bộ theo controller (PENDING/APPLIED/MISMATCH/UNKNOWN). *(`config_sync`, `applied_config_version` trong `GET /devices/sensor-nodes`, `config_version` trong Zone)* *(Mobile: Len, 19/11, nhánh `fix/mobile`, `13e9b9f7`: dòng thiết bị ở Màn B, chi tiết controller và danh sách controller trong Cài đặt nhà hiện bước áp cấu hình theo `config_sync` (chờ kết nối, đang gửi, đã áp, chưa áp cấu hình mới — màu cảnh báo, không rõ phiên bản) và phiên bản đang chạy.)*
- [x] Test TC-ST-28…32 (5 case config sync, Report 5); jest phủ thêm `(new) → PENDING` và lối ra của `UNKNOWN` (không thêm case vào 170).

### G-09 — Màn SF-01 (P1) — Kiệt (backend), Nhi (in nhãn ở Admin, in mã tầng trên web), Len (setup QR trên mobile), Tuấn (`/onboarding` web)

- [x] Web Admin: in nhãn ngay sau khi thêm thiết bị (`qrcode`), hiện broker secret một lần để flash. *(Nhi, 11/11, `042c3fb`, nhánh `feat/g09-device-setup`: trang `/system/device-stock` — thêm thiết bị → popup hiện một lần nhãn QR `swiftletcare://claim?d=…&k=…` kèm mã thiết bị, mã kích hoạt, nút In nhãn (iframe ẩn, nhãn 60 × 32 mm) và mật khẩu broker có nút Sao chép, không in lên nhãn; bảng trạng thái nhãn (§6.16) có tìm kiếm, lọc loại và trạng thái nhãn, sắp theo thiết bị hoặc ngày nhập; menu dòng cấp lại mã kích hoạt, cấp lại mật khẩu broker, thu hồi đúng trạng thái API cho phép; API chưa có tìm kiếm/sắp xếp nên trang tải cả kho rồi lọc ở client; `7b5c26a`: danh sách của `SelectMenu field` (ô chọn trong popup) nền trắng đặc thay kính mờ, áp cho mọi popup có ô chọn — `AddHouseModal`, `HarvestFormModal`, `SpeakerScheduleModal`, `FarmMembersManager` của Len và `FarmHouseZonePicker` của Tuấn — Len, Tuấn duyệt)*
- [x] Màn Zone: in mã QR tầng. *(Nhi, 11/11, `eb3a601`: menu "…" của trang Zone (Farm Owner) → In mã QR tầng `swiftletcare://zone?z=<zone ID>` kèm nhà, tầng, tên Zone; mã sinh ở `lib/qrCode.ts`, cùng định dạng bộ quét mobile, test `qrCode.test.ts`)*
- [x] Cấp lại key cho thiết bị đã gỡ (BR-26), sửa `rotateProvisionedKey` và comment cũ "secretKey trong NVS". *(Kiệt, 09/11, `adf3a60` spec + `7631056` backend, nhánh `feat/g09-device-setup`: cấp được khi thiết bị `IN_STOCK` hoặc `RELEASED`, đang dùng hoặc đã thu hồi thì 409; `GET /admin/provisioned-devices` trả `stock_status` (Report 3 §6.16) cho màn kho của Nhi; TC-ST-26 thêm trường hợp `RELEASED`)*
- [x] Mobile: quét nhãn + mã tầng (`expo-camera`), hướng dẫn Wi-Fi AP-mode, màn tiến trình (PENDING → ONLINE → APPLIED). *(Len, 12/11 — Nhi ghi thay theo nhờ của Len: quét nhãn và mã tầng theo thứ tự nào cũng được, hoặc chọn khu vực từ danh sách; đăng ký thiết bị, hướng dẫn Wi-Fi AP-mode, tiến trình Đã đăng ký → Đã kết nối, nhắc khi quá 15 phút chưa kết nối. Len, 12/11, nhánh `feat/g09-device-setup`: bước "Đã áp cấu hình khu vực" đọc `config_sync` của G-08 (PR #150) — `APPLIED` là xong, `PENDING` sau khi kết nối là đang chờ, `MISMATCH` báo hệ thống đang gửi lại, `UNKNOWN` ghi firmware trước 2.1.0 không báo phiên bản; hỏi lại mỗi 5 giây tới khi `APPLIED` hoặc `UNKNOWN`; test `getConfigApplyStep` trong `device.utils.test.ts`; chưa thử trên máy với controller firmware 2.1.0. Còn ngoài dòng này: màn dời controller sang Zone khác (FARM-FR-007b) và trạng thái đồng bộ trên danh sách thiết bị của màn nhà, ghi ở nợ của `mobile/CLAUDE.md`)* *(Len, 13/11, nhánh `feat/g09-device-setup`, sửa theo review: ô "Lý do" khi gỡ, khôi phục và "Lý do thay" khi thay thiết bị dùng bàn phím chữ (trước là bàn phím số nên không hoàn tất được); dời được cả controller không trực tuyến (backend không kiểm trạng thái), sheet dời báo thiết bị nhận cấu hình khu vực mới khi kết nối lại, 409 chỉ còn nghĩa thiết bị đã gỡ; tiến trình: thiết bị mất kết nối mà chưa áp cấu hình thì về bước chờ kết nối, không quay mãi ở bước nhận cấu hình, chỉ dừng hỏi lại khi thiết bị trực tuyến; thay thiết bị: câu quét nhầm hiện màu lỗi, nhập trùng mã thiết bị cũ báo "Thiết bị mới phải khác thiết bị cũ" thay vì "mã kích hoạt không đúng". Còn chờ: ảnh chụp các sheet dời, thay, gỡ, khôi phục trên máy cho PR)* *(Len, 15/12, nhánh `feat/mobile-web-parity`: quét mã đã đọc hoặc không đúng loại thì chỉ khung ngắm nháy, camera giữ nguyên nên không chớp đen; mã còn trong khung chỉ báo một lần; test `QrScanner.test.tsx`; chưa thử trên máy)*
- [x] Web: `/onboarding` cho Farm Owner. *(Tuấn, 11/11, `cbfcb635`, nhánh `feat/g09-device-setup`: wizard 4 bước cho SENSOR_NODE (Vị trí→Xác thực→Kết nối AP+WiFi→Đợi kết nối) và 3 bước cho CAMERA_NODE (Vị trí→Xác thực→Đợi kết nối); QR URI parse `swiftletcare://claim?d=…&k=…` có toggle input; CAMERA_NODE gửi `house_id` đúng FARM-FR-004; nút "Hướng dẫn Lắp đặt" trong TechnicianDevicesPage cho FARM_OWNER + TECHNICIAN; 12/12 vitest pass)* *(Nhi làm thay Tuấn, 13/11, sửa theo review PR #139: camera chờ trạng thái ở room `house:<id>` (`joinHouse`/`leaveHouse` trong `lib/socket.ts`, Step 5 nghe qua hook `useDeviceStatusEvents` thay vì import socket, FE_Design 13.4) và đọc `GET /devices/camera-nodes?houseId=`; khoá loại và vị trí ở bước 1 sau khi đã đăng ký; bỏ mật khẩu AP (firmware mở AP không mật khẩu); kiểu `RegisterCameraInput` thay `as unknown as`; đọc nhãn QR bằng `parseDeviceLabelCode` ở `lib/qrCode.ts`, test gọi hàm thật)*
- [x] **Bảo — firmware:** bỏ ô địa chỉ broker khỏi trang AP-mode của bản production (`esp32prod`); broker là tên miền nạp lúc flash cùng credential, bản dev vẫn tìm broker qua mDNS (FARM-FR-003c, BR-27, BM02 S-03; hạn 02/12/2026). *(firmware 2.1.0, PR #150: bản production chỉ hỏi Wi-Fi, bỏ qua `mqttBroker` gửi lên, không dùng mDNS hay địa chỉ đã lưu)*

### G-10 — FCM (P0-Demo, cần cho NFR-02) — Bảo (backend; Kiệt làm thay theo phân công của Bảo, PR #140), Len (mobile, đo NFR-02)

- [x] Backend: *(Kiệt làm thay Bảo, 09/11, nhánh `feat/g10-fcm-push`: `4dedb0d` spec + `177dedc` backend; credential là file service account trỏ bằng `FIREBASE_SERVICE_ACCOUNT_PATH`, `.gitignore` chặn file này ở mọi thư mục; token Expo bị từ chối 422; ẩn danh tài khoản xoá token; **chưa gửi thật** vì nhóm chưa có project Firebase)*
  - collection `pushtokens`;
  - `POST`/`DELETE /notifications/push-tokens`;
  - adapter `push` dùng `firebase-admin` (credential qua biến môi trường, không commit);
  - xoá token FCM báo invalid;
  - không log token.
- [x] Mobile: `expo-notifications` lấy FCM token sau đăng nhập, huỷ khi đăng xuất; mở thông báo thì vào chi tiết cảnh báo. *(Len, 11/11, nhánh `feat/g20-farm-technician`, theo api-spec của `feat/g10-fcm-push`: lấy FCM device token (`getDevicePushTokenAsync`, chỉ Android) và `POST /notifications/push-tokens` sau đăng nhập khi đã cho phép, `DELETE` trước khi đăng xuất; chỉ xin quyền khi người dùng chạm "Nhận push trên máy này"; bấm push mở đúng cảnh báo (data `{ kind, id }`), báo cáo, hoặc chuông. Còn chờ: G-10 merge vào develop, bản build có `google-services.json`, rồi đo NFR-02)* *(Len, 12/11 — Nhi ghi thay theo nhờ của Len: lấy token, gửi lên sau đăng nhập, gỡ khi đăng xuất, bấm push mở đúng màn đã xong. Chưa nhận push thật vì cần đủ ba điều: nhánh `feat/g10-fcm-push` merge vào `develop`; bản build có `google-services.json` (Expo Go không lấy được FCM token); chỉ Android, iOS chưa làm. Đo NFR-02 (cảnh báo tới máy trong 5 giây) chờ hai điều đầu)* *(Len, 12/11, nhánh `feat/g10-fcm-push`: phần code mobile xong — thêm `mobile/app.config.js` đặt `android.googleServicesFile` từ biến môi trường kiểu file `GOOGLE_SERVICES_JSON` của EAS hoặc `mobile/google-services.json` (gitignored), không có file thì bỏ qua để Expo Go vẫn chạy; plugin `expo-notifications` có `defaultChannel: "alerts"` để push lúc app chạy nền vào kênh ưu tiên cao (backend không gửi kênh); sửa `mobile/CLAUDE.md`, `MOBILE_GUIDE.md`. Chưa thử với push thật. Còn chờ, ngoài mobile: nhánh `feat/g10-fcm-push` merge vào `develop`; nhóm tạo project Firebase, đưa `google-services.json` lên EAS và service account cho backend; iOS; đo NFR-02 sau hai việc đầu)*
- [x] Test TC-F08-03 (mock Firebase Admin). *(`pushNotification.test.ts`, `177dedc`)*

### G-11 — MF-06 (P0-Demo) — Kiệt (backend), Nhi (web), Len (mobile)

- [x] `houses.health_levels` (Domain Expert sửa, Farm Owner khi không có chuyên gia). *(Kiệt, 31/10, `caf7eef` spec + `f502b5b` backend, nhánh `feat/g11-health-assessment` tạo từ nhánh G-06: `GET`/`PUT /farms/houses/{houseId}/health-levels`, sai khoảng 400 như các tham số khác)*
- [x] Job `weather` mỗi giờ (Open-Meteo, chỉ gửi tọa độ), `weatherobservations` TTL 90 ngày. *(31/10)*
- [x] Job `healthAssessment` sau `returnRate` *(31/10; phiên không đầy đủ do `EDGE_AI_DEGRADED` (VISION-FR-020) và khung phiên theo lịch do G-12 bổ sung vào `isFlockDayComplete`, `sessionWindows`)*:
  - chỉ số và completeness theo từng nguồn (BR-28);
  - luật BR-29 theo thứ tự;
  - mưa BR-30;
  - bỏ `NOISE_ANOMALY` đã `DISMISSED`;
  - nhà `ATTRACTING`: không đánh giá chỉ số đàn, không tạo `LOW_RETURN_RATE`, không trả `INSUFFICIENT_DATA` vì thiếu số đếm (BR-46) — *xong 12/11 (`78ada1a` spec, `e5ebd08` backend, Kiệt): giai đoạn nhà `PUT /farms/houses/{houseId}/stage` làm luôn trong PR #126; về `OCCUPIED` thì nền BR-21 chỉ tính các ngày sau lần chuyển; mã lý do mới `ATTRACTING_STAGE` có câu dịch ở web (`health.i18n.ts`, Nhi)*;
  - lưu `current_status` và `current_reasons`;
  - tính lại khi có dữ liệu trễ hoặc kết luận mới trong 7 ngày.
- [x] Chấm điểm (BR-31, chặn ở **API**, không chỉ ở màn hình): với Farm Owner/Domain Expert chưa chấm hoặc chưa bỏ qua ngày đó trong 7 ngày, mọi endpoint (ngày, báo cáo ngày/tuần/tháng, CSV) trả ngày **không có** status, reasons, rating của người khác; thông báo "ngày đã sẵn sàng" không kèm status; `POST …/rating` lưu rating + `evaluation_snapshot` trong một lần ghi atomic rồi mới trả status; `POST …/skip` mở status, không tính vào NFR-14; không cho đổi rating sau khi đã xem, chỉ thêm ghi chú; trạng thái chấm theo **từng người** (PENDING → RATED / SKIPPED / EXPIRED, Report 3 §6.18), quá 7 ngày người chưa chấm thành `EXPIRED`; ngày không có trạng thái chấm riêng. Test TC-F22-01..03 thử xem trước qua mọi endpoint. *(31/10: ngày, danh sách, CSV, độ khớp đều che; báo cáo ngày/tuần/tháng che khi làm phần báo cáo bên dưới)* *(11/11, `be17a57`: báo cáo theo nhà che thêm tỷ lệ chim về của ngày người gọi chưa chấm và tính lại trung bình — Nhi phát hiện khi sửa review web)*
- [x] **Theo SRS 4.2.0 (09/11):** đổi người chấm (BR-31, EXPERT-FR-012): người chấm là Farm Technician được giao nhà (mỗi ngày) và Farm Owner (ngày có mặt ở nhà); Domain Expert không chấm. Với người chấm chưa chấm hoặc chưa bỏ qua ngày đó trong 7 ngày, mọi endpoint (ngày, báo cáo ngày/tuần/tháng, CSV) trả ngày **không có** status, reasons, rating của người khác; thông báo "ngày đã sẵn sàng" không kèm status; `POST …/rating` lưu rating + `evaluation_snapshot` trong một lần ghi atomic rồi mới trả status; `POST …/skip` mở status, không tính vào NFR-14; không cho đổi rating sau khi đã xem, chỉ thêm ghi chú; trạng thái chấm theo **từng người** (PENDING → RATED / SKIPPED / EXPIRED, Report 3 §6.18), quá 7 ngày người chưa chấm thành `EXPIRED`; ngày không có trạng thái chấm riêng. Domain Expert xem các ngày đánh giá lệch với trạng thái và chỉnh mức của nhà (EXPERT-FR-022). Test TC-F22-01..03 thử xem trước qua mọi endpoint. *(Kiệt, 10/11, `4dda5e6` spec + `08c5e18` backend: phần **Farm Owner** xong — `ASSESSOR_ROLES` chỉ còn `FARM_OWNER`, Domain Expert và Administrator chấm, bỏ qua, ghi chú đều 403, chuyên gia thấy đủ trạng thái (`my_rating_state` null) và không còn nhận thông báo "ngày đã sẵn sàng", độ khớp chỉ tính người chấm. Farm Technician xong (Kiệt, 12/11, `621bd480` spec + `d515d45d`, sau khi G-20 merge): `FARM_TECHNICIAN` trong `ASSESSOR_ROLES`, chỉ nhà được giao, thông báo "ngày đã sẵn sàng" tới thợ được giao. Web (Nhi, 10/11): Domain Expert ở `/health` thấy mọi ngày có trạng thái, không còn cột "Đánh giá của bạn", bộ lọc "Cần đánh giá" và nút ghi chú)*
- [x] Chuyên gia xem các ngày lệch và chỉnh mức của nhà (EXPERT-FR-022): bước chi tiết ở `todo-final-scope.md` (G-11 phần mới). *(backend: Kiệt, 10/11, `4dda5e6` spec + `08c5e18` backend: `GET /health-reports/disagreements?houseId|farmId&from&to` trả ngày có điểm khác ảnh chụp, kèm chỉ số, lý do, mức của nhà; chỉnh mức dùng `PUT /farms/houses/{houseId}/health-levels` có sẵn (audit trước/sau); chủ ở farm có chuyên gia 403. Web: Tuấn, 10/11, nhánh `feat/g11-health-assessment`, commits `1c5ee85c` + `bf936377`: DisagreementsSection với scope filter, KPI strip, Bento grid mức chỉ số; DisagreementDayCard; ExpertHealthLevelsModal (BR-28); 8 unit tests; 245/245 tests pass)*
- [x] CSV chỉ số theo ngày. *(31/10: `GET /health-reports/days.csv`, mỗi dòng 1 nhà × 1 ngày, không có id nội bộ, che theo BR-31)*
- [x] Báo cáo theo House ngày/tuần/tháng (`househealthreports`, unique `house_id + kind + period_start + period_end`), migrate báo cáo tuần theo Zone cũ. *(Kiệt, phần b, 03/11, `49e1360` spec (Nhi duyệt) + `cc3b04a` + `9e6a40d` backend, trên #126: ngày sau đánh giá ngày, tuần thứ Hai 06:00, tháng ngày 1 06:00, theo yêu cầu `POST /health-reports` tối đa 31 ngày; `GET /health-reports/{id}` có `days` che theo BR-31, `status_counts`, `hidden_days`; báo cáo ngày không có thông báo riêng. Báo cáo tuần theo Zone cũ, `?zoneId`, `/preview` giữ `deprecated` cho màn của Tuấn và Len — **chuyển dữ liệu cũ sang theo nhà khi màn báo cáo mới thay màn cũ**)*
- [x] PDF bằng `jspdf` ở web. *(Nhi, 03/11, nhánh `feat/g11-health-assessment`: khung "Báo cáo sức khỏe" dưới bảng ngày ở `/health` — lọc Ngày/Tuần/Tháng/Theo yêu cầu, popup tạo báo cáo theo yêu cầu (1 nhà, tối đa 31 ngày, kiểm trước như backend), ngăn chi tiết (trạng thái các ngày, đàn chim, thời tiết, từng Zone, các ngày, kết luận), nút Tải PDF ở bảng và ở ngăn chi tiết; PDF dựng từ cùng `healthReport.utils.ts` với ngăn chi tiết nên đúng số trên màn, không in id, ngày chưa đánh giá vẫn che (BR-31); font Plus Jakarta Sans (OFL) ở `public/fonts/` cho dấu tiếng Việt, `jspdf` chỉ tải khi bấm. Kết luận vẫn viết ở màn chuyên gia của Tuấn. Cập nhật 10/11: `/health` chia 2 tab (Đánh giá theo ngày, Báo cáo sức khỏe; tab ghi trên URL `?tab=report`); chi tiết báo cáo chuyển từ ngăn bên sang trang riêng `/health/report` (id qua history state) (Farm Owner, Domain Expert) — tóm tắt trạng thái, đàn chim, thời tiết, kết luận, mỗi ngày 1 dòng có lý do và đánh giá, bảng so sánh Zone; cùng số liệu với PDF)*
- [x] `ANALYTICS-FR-014`: đồng thuận + CI 95 %, kappa có trọng số tuyến tính, Gwet's AC1, ma trận nhầm lẫn, ngày `INSUFFICIENT_DATA` tách riêng. *(31/10: `GET /health-reports/evaluation`, kèm tỷ lệ báo động giả theo từng nguồn)*
- [x] Sửa theo góp ý của Nhi trên PR #126 *(Kiệt, 02/11, `395cb17` spec + `5baed97` backend)*:
  - lý do trạng thái ngày lưu dạng mã `{code, source, level, values}` (schema `HealthReason`), cả trong ảnh chụp lúc chấm — web, mobile tự dịch VI/EN;
  - `GET /health-reports/days?myRatingState=` (màn "ngày cần chấm", hàng đợi việc);
  - CSV `?lang=vi|en`.
- [x] Web: trạng thái ngày, màn đánh giá, mức chỉ số, CSV. *(Nhi, 03/11, nhánh `feat/g11-health-assessment`, `ff84550`…`05a40ff`, `0573ff7`: trang `/health` cho Farm Owner và Domain Expert — bảng ngày khung 10 dòng, lọc "Cần đánh giá" và 7/14/30 ngày; popup đánh giá giữ nháp, bỏ qua xác nhận không hoàn tác; ngăn chi tiết: trạng thái, lý do, 4 chỉ số, thời tiết, các đánh giá; popup mức chỉ số dạng bảng điều kiện; CSV theo ngôn ngữ màn; chữ: "đánh giá" chỉ dành cho người, hệ thống "tính trạng thái"; `ConfirmModal` nhận chữ có định dạng, `Modal` thêm `closeOnBackdrop`; thư mục `components/features/farm-owner/health/` — Len duyệt)*
- [x] **Kiệt:** `can_edit` trong `HouseHealthLevels` của `GET /farms/houses/{houseId}/health-levels`, tính bằng `assertExpertDecision` như `PUT` — web đang đoán theo `members[].role` nên không biết chuyên gia bị khoá (sau `02ec43d`); tới khi có, web chuyển sang chỉ xem khi `PUT` trả 403. *(Nhi đề xuất 03/11; Kiệt 03/11, `ac44918` spec + `2edb284` backend — web dùng `can_edit` thay phần đoán)*
- [x] Mobile: trạng thái ngày, màn đánh giá, báo cáo (G-16 bước 7, 9). *(Len)* *(Len, 11/11, nhánh `feat/g11-health-assessment`: thẻ "Trạng thái ngày" ở màn nhà; màn `health` (các ngày của 1 nhà, lọc Cần đánh giá / 7 / 14 / 30 ngày) và `health/[dayId]` (ngày còn PENDING = form chấm, chấm/bỏ qua xong = chi tiết: trạng thái, lý do dịch từ `HealthReason`, 4 chỉ số, thời tiết, các đánh giá, thêm ghi chú `PATCH …/rating/note`); "Việc chờ bạn" ở Trang chủ đếm ngày chờ thật (`GET /health-reports/days?farmId&myRatingState=PENDING`) và mở ngày chờ cũ nhất; tab Báo cáo của Phân tích chuyển sang báo cáo theo nhà (Ngày / Tuần / Tháng / Theo yêu cầu, ngày chưa chấm bị che, tạo báo cáo theo yêu cầu tối đa 31 ngày `POST /health-reports`), chỉ xem — PDF/CSV ở web; "Báo cáo mới" ở Trang chủ đọc báo cáo theo nhà, bỏ qua báo cáo Zone cũ; chỉ Farm Owner (`rateHealthDay`). Còn chờ: Farm Technician chấm điểm (backend G-20); chạy thử trên thiết bị)* *(Len, 12/11, nhánh `feat/g11-health-assessment`, sửa theo review lần 3 của PR #126: mở báo cáo khác từ thông báo thì tab Báo cáo đặt lại loại kỳ và báo cáo mở (key theo `reportId`); chấm hoặc bỏ qua gặp 409 thì tải lại danh sách ngày chờ chấm, ngày của nhà và báo cáo; vai trò người chấm theo enum `HealthRaterRole`, nhãn lấy từ `getRoleLabel` ("Kỹ thuật viên nhà yến"); thêm tiếng Anh cho hướng dẫn quan sát BR-37; xoá `preview` theo Zone (API, endpoint, kiểu) vì không còn chỗ gọi. Theo review tiếp: chỉ tác giả thấy nút "Sửa kết luận" (`canEditConclusion`, EXPERT-FR-006 — dòng `canWrite` do Len viết trong tab Báo cáo dùng chung); bỏ comment preview còn sót ở `apiEndpoints.ts`. Còn chờ: ảnh chụp màn hình mobile cho PR, ghi rõ máy thật hay giả lập)*
- [x] Web (Nhi) + mobile (Len): màn chấm điểm hiện hướng dẫn quan sát BR-37 trước khi chọn mức, nhắc "chấm trước khi xem biểu đồ" và có nút "Bỏ qua" cho ngày không ra nhà yến. *(Web: Nhi, 10/11 — popup đánh giá hiện khung "Quan sát tại nhà yến" với 6 nhóm BR-37 (đàn chim, môi trường, không khí, xáo trộn, thiết bị, dấu hiệu nặng), ba mức theo đúng định nghĩa BR-37, câu nhắc đánh giá trước khi xem biểu đồ và "không ra nhà yến thì bỏ qua, đừng đoán".)* *(Mobile: Len, 11/11, nhánh `feat/g11-health-assessment`: `HealthRatingForm` hiện câu nhắc "đánh giá trước khi xem biểu đồ", khung "Quan sát tại nhà yến" 6 nhóm BR-37 cùng câu với web, 3 mức kèm định nghĩa, ghi chú; "Bỏ qua ngày này" hỏi xác nhận "không thể hoàn tác"; 409 `RATING_CLOSED` thì báo và tải lại ngày)*
- [x] Test phần a: TC-F20-01..03, TC-F21-02, TC-F22-01..03, TC-ST 6.17 và 6.18. *(31/10: `healthAssessment.test.ts`, `healthDays.test.ts`, `weather.test.ts`, `agreement.util.test.ts`; backend 629/629)*
- [x] Test TC-ST 6.9 (sinh báo cáo theo nhà) và TC-F21-01 (xem báo cáo). *(03/11, `houseHealthReport.test.ts`, backend 660/660)*
- [x] Test TC-F21-03 (PDF, thủ công, sau khi có màn báo cáo web). *(Nhi, 11/11: tải PDF báo cáo ngày, so với màn `/health/report` — số liệu khớp, không có id nội bộ. Report 5 vẫn in "Not run" vì `gen_report5.py` chưa nhận kết quả ca thủ công — Bảo)*
- [x] Test lại theo người chấm mới: TC-F22 và TC-ST-44…53 (trạng thái ngày 6.17, lượt chấm 6.18, báo cáo 6.9). *(Kiệt, 10/11, `08c5e18`: TC-F22-02, TC-F22-03 và TC-ST 6.18 SKIPPED, RATED → RATED, chặn chấm lại viết bằng jest; TC-F22-01 và TC-ST 6.17 tạo ngày, 6.18 RATED, EXPIRED phần Farm Technician xong 12/11 (`d515d45d`, `healthDays.test.ts`); backend 673/673)*

### G-12 — Đếm chim (P1) — Bảo (AI, backend; test vẽ khung của AI node do Kiệt làm thay, PR #145), Tuấn (trình vẽ vòng đếm trên web), Len (trình vẽ vòng đếm trên mobile cho Farm Technician), Len, Tuấn, Nhi (gán nhãn, đếm clip)

- [x] Backend: *(Bảo, 17/11/2026, nhánh `feat/g12-counting-schedule`, PR #164: `GET/PUT /farms/houses/{houseId}/counting-schedule` (chuyên gia; Farm Owner khi farm chưa có chuyên gia), lịch áp từ hôm sau, có lịch sử; phiên tính từ số 5 phút của từng camera trong khung của ngày và lưu kèm khung; `EDGE_AI_DEGRADED` mở trong khung thì phiên không đầy đủ, ngày đó không kiểm `LOW_RETURN_RATE` và không vào nền; job chạy 5 phút một lần, mỗi nhà một lần mỗi ngày, 15 phút sau khung chiều của chính nhà đó. Màn lịch đếm web và chữ `missing: INCOMPLETE` trên web: Nhi, cùng PR. Còn: mục lịch đếm và chữ `INCOMPLETE` trên mobile (Len), AI node theo lịch cho số trực tiếp (xong 18/11/2026, Bảo, PR #168: `session_windows` 7 ngày tới trong `config` retained))*
  - lịch đếm theo mùa và khung tạm (VISION-FR-019);
  - phiên tính từ bucket 5 phút theo khung của ngày (`window_start`, `window_end`);
  - phiên không đầy đủ khi `EDGE_AI_DEGRADED` mở trong khung (VISION-FR-020);
  - job tỷ lệ chạy 15 phút sau khung chiều của từng House;
  - heartbeat AI có `fps` < 10 thì `EDGE_AI_DEGRADED`. *(xong 12/11, Kiệt: `b39cc43` spec + `2cbdcb8` backend, nhánh `feat/g12-annotate-test`: heartbeat dưới `MIN_AI_FPS` (10) mở 1 `EDGE_AI_DEGRADED` của nhà, `metadata.cause = LOW_FPS`; đủ fps thì đóng; 13/11 `72f9046` theo review #145: `fps: 0` ở heartbeat đầu sau khi nút AI khởi động là chưa đo, không xét, nên khởi động không mở cảnh báo giả)*
- [x] Web chuyên gia: lịch đếm của nhà (VISION-FR-019). *(Nhi làm thay theo nhờ của Tuấn, 17/11, nhánh `feat/g12-counting-schedule`, PR #164: trang `/domain-expert/counting-schedule` "Lịch đếm chim" — khung đang áp hôm nay kèm nguồn (khung tạm, hồ sơ mùa, mặc định), hồ sơ theo mùa (tối đa 12) và khung tạm (tối đa 60) sửa rồi lưu cả lịch, áp từ ngày mai, lịch sử các lần sửa; kiểm trước giờ HH:mm, giờ bắt đầu trước kết thúc, khung sáng kết thúc trước khung chiều, ngày có thật (`countingSchedule.validation.test.ts`), chồng ngày do backend kiểm; `COUNTING_SCHEDULE_UPDATED` trong lịch sử hoạt động; Tuấn duyệt. Mobile (Len) chưa làm)*
- [x] Vòng đếm (VISION-FR-018): Domain Expert **và Farm Technician của nhà có camera** được vẽ, có lịch sử, vai trò và audit (Farm Owner khi farm không có chuyên gia, BR-22); technician nhà khác bị 403. Web: trình vẽ trên khung hình live (Tuấn); mobile: trình vẽ cho technician (Len). *(Len, 12/11, nhánh `feat/g12-annotate-test`, PR #145, `7c5df0a1`: nút "Vẽ vòng đếm" trên khung camera của nhà cho Domain Expert, Farm Technician của nhà, Farm Owner khi farm chưa có chuyên gia (BR-22); chạm 3–12 điểm quanh lỗ ra vào trên khung live, bỏ điểm cuối / vẽ lại, bắt buộc chọn chiều bay ra hay về tổ; lưu qua `PUT /devices/camera-nodes/{id}/counting-ring`, báo khi AI node chỉ nhận vòng lúc kết nối lại và số đếm trước, sau khi đổi không so sánh được. 13/11 sửa theo review: nút và tiêu đề dùng key riêng (EN "Draw counting ring", không trùng nhãn lịch sử "Drew counting ring"). Nút hiện khi nhà đã gắn camera và người dùng được vẽ (chạm khung camera để hiện cột nút); seed: `cam_001` chưa gắn nhà, `owner@` không thấy nút vì farm có `expert@`, thử bằng `tech@` hoặc `expert@`. Khung có hình khi camera ONLINE và AI node đẩy luồng lên MediaMTX; chưa có luồng thì nền đen kèm lý do, vẫn đặt điểm và lưu được. Còn chờ: ảnh chụp màn hình trên máy cho PR; web của Tuấn)* *(Tuấn, 17/11, nhánh `feat/g12-counting-schedule`, `eab85080`: trang `/domain-expert/counting-ring` — chọn camera của nhà, phủ SVG lên luồng WHEP, chạm 3–12 đỉnh thêm/xoá quanh lỗ ra vào, chọn chiều bay (vào vòng là ra tổ hay về tổ), cảnh báo khi nút AI chỉ nhận vòng lúc kết nối lại (`ring_delivered=false`), lịch sử vòng đếm; thêm kiểu `CountingRing`/`counting_ring_history` vào `device.types`, mục menu + `MENU_ACCESS` + route (file của Nhi — cần Nhi duyệt phần thêm); tsc/lint/vitest/build xanh. Còn: ảnh chụp màn hình, test trình duyệt)*
- [x] AI pipeline: tách phần vẽ khung + vòng thành hàm có test `tests/test_annotate.py` (TC-F11-01: mọi khung có vòng và hộp kèm track ID). *(Kiệt làm thay Bảo, 10/11, `a29396e`, nhánh `feat/g12-annotate-test`: hàm vẽ `draw()` trong `src/pipeline.py` đã tách từ trước, dùng chung cho stream và `tools/track_clip.py`; thêm `tests/test_annotate.py` (vòng, hộp và `#id` từng chim, dòng số đếm, khung không có chim, chạy qua `FramePipeline` + ByteTrack thật với engine giả); sửa lỗi nhãn `#id` của chim sát mép trên bị vẽ ra ngoài khung — `label_origin()` đặt nhãn dưới hộp; 13/11 `decf11e` theo review #145: chim sát mép phải thì dời nhãn sang trái theo độ rộng chữ, thêm 1 test. AI pipeline 56/56)*
- [ ] Đánh giá NFR-09 (VISION-FR-016): P/R phát hiện trên ≥ 200 khung có nhãn hộp cho mỗi điều kiện sáng (IoU ≥ 0,5) và sai số đếm trên 20 clip, đều lấy từ ngày quay không dùng cho train, val, chọn model, ngưỡng confidence, vòng đếm hay tham số tracker; nếu đã chia ngẫu nhiên theo frame trên Roboflow thì chia lại theo ngày (`tools/split_by_day.py`).
- [ ] Model: v1 đã train (03/11/2026), lệch đếm tay khoảng 10 %; train v2 trên frame khó và đo lại trên cùng ngày test (mục 3).

### G-13 — Đo dòng tải (P1, It. 3) — Bảo

- [x] Firmware: ADS1115 (Adafruit ADS1X15), học dòng bình thường 30 giây đầu mỗi tải, so với trạng thái relay (BR-32), `ACTUATOR_FAULT`; telemetry `pump_current_a`, `fan_current_a`; test native TC-F06-01..03. *(Kiệt làm thay Bảo theo phân công của Bảo, 13/11, `03528a3`, nhánh `feat/g13-current-sensing`: phần logic xong — `pid/ActuatorCurrentMonitor` học dòng 30 s đầu của một lần BẬT, báo khi relay BẬT mà dòng < 50 % hoặc TẮT mà > 20 % đủ 30 s (cộng dồn theo trạng thái relay), hết lỗi sau 30 s chạy đúng, `relearn()` sau khi thay tải; test native `test_actuator_current` 10 test gồm TC-F06-01..03. Phần nối với board (đọc ADS1115, NVS, gửi `ACTUATOR_FAULT`, telemetry, 2.3.0) làm ở dòng 18/11 bên dưới; còn học lại theo yêu cầu và thử trên board rev B2)*
- [x] Backend lưu dòng, nhận cảnh báo (HIGH). *(Kiệt làm thay Bảo, 13/11, `e18a799` spec + `a0ac995` backend, nhánh `feat/g13-current-sensing`: telemetry lưu `pump_current_a`, `fan_current_a` (số âm bỏ); `ACTUATOR_FAULT` mức HIGH giữ `load`, `fault`, `normal_current_a`, `current_a` trong `details`, gộp trùng theo từng tải; thuộc nhóm cảnh báo theo đợt nên tự đóng 60 phút sau lần gửi lại cuối)*
  *(Bảo, 18/11/2026, nhánh `feat/g13-current-sensing-wiring`, firmware 2.3.0: `sensors/CurrentSensor` đọc ADS1115 của board rev B2 (0x48, GPIO21/22, shunt 0,1 Ω), nối `ActuatorCurrentMonitor` với relay, lưu mức học vào NVS, telemetry có dòng, gửi `ACTUATOR_FAULT` kèm tải và dòng; build `esp32dev`, `esp32prod`, native 99/99. Chưa có học lại theo yêu cầu (giới hạn ghi ở `firmware/README.md`). Chưa thử trên board: chờ làm board rev B2, danh sách thử ở `firmware/README.md`.)*

### G-14 — Mô hình dữ liệu theo ERD (P1) — Kiệt; trường của gap nào thì làm trong PR gap đó; Nhi làm form thu hoạch web, Len trên mobile

- [x] `users.status` thay `is_active` (+ `locked_reason`, `locked_at`, `deletion_requested_at`, `deleted_at`).
- [x] `auditlogs`: `actor_role`, `farm_id`, `before`, `after`, `source_ip`, `client`, `correlation_id`.
- [x] `harvestbatches`: `nest_type`, `photo_object_key` (MinIO); `flock_snapshot` của House (HARVEST-FR-003).
- [x] `notifications.ref.type` mở rộng (SDD 6.1).
- [x] `telemetries`: `stale_fields`, `anomaly_fields`, `buffered`.
- [x] Migration theo SDD 6.4; `npm run db:script`; test `dbScript`/`databaseScript` xanh.

*(Bảo làm thay Kiệt, 18/11/2026, nhánh `feat/g14-erd-fields`:*
- *`status` theo SM-14, khoá chỉ từ `ACTIVE` (đang chờ xoá thì 409), API vẫn trả `is_active`, `deactivated_*` suy ra cho web/mobile;*
- *audit có `before`/`after` chép từ `metadata`, `source_ip`, `client` (User-Agent), `correlation_id` (header `X-Request-Id`);*
- *telemetry ghi cảm biến null vào `stale_fields`, chỉ số vượt ngưỡng vào `anomaly_fields`, mẫu `telemetry/buffered` có `buffered`;*
- *ảnh lô `PUT /harvests/{id}/photo` → `photo_object_key`, `photo_url` ở chi tiết; thông báo thao tác thiết bị có `ref.kind = device_action`;*
- *`npm run migrate:erd-fields`; `db:script` chạy lại; cột sản lượng của so sánh nhà đọc chu kỳ đóng gần nhất (G-26).*
- *Chọn ảnh trên web xong (Bảo làm thay Nhi, 18/11/2026, nhánh `feat/g14-web-harvest-photo`): ô "Ảnh lần thu" ở form tạo/sửa, gửi lên mọi đợt của lần thu, màn chi tiết hiện ảnh.*
- *Còn: chọn ảnh trên mobile (Len); web, mobile chuyển sang đọc `status`.)*

### G-15 — Dọn web (P1) — Tuấn (chuyên gia, Technician), Nhi (ma trận quyền), Bảo (`/stream/:id`)

> **Từ 09/11/2026:** mọi dòng về role `TECHNICIAN` cũ dưới đây (mọi farm, `/ota`, chỉ cảnh báo thiết bị) đã bị thay bằng G-20: `FARM_TECHNICIAN` chỉ thao tác trên nhà được gán, lệnh từ xa và OTA thuộc console của Administrator. Không mở rộng các quyền cũ; sửa ma trận quyền theo Report 3 §2.4 trong PR của G-20.

- [x] **Tuấn:** bỏ dữ liệu giả của màn chuyên gia (`expertFallback.service.ts`, `data/mocks/`), nối API thật; chuyển thư mục theo FE_Design §12 (`domain-expert/`, `apis/`).
- [x] **Bảo:** xoá route `/stream/:id` và trang stub `FarmOwnerLiveStreamPage` (ghi Raspberry Pi); live xem ở `/vision` (`LiveCameraCard`/`useWhepStream`, token 60 giây, chỉ Farm Owner và Domain Expert); bỏ mọi chữ Raspberry Pi/RPi (FE_Design §12.0 c dòng 3). *(01/11: xoá route, lazy import và `FarmOwnerLiveStreamPage.tsx`, dòng `/stream` ở `MENU_ACCESS` và bảng test; chữ RPi/Raspberry Pi ở `farmStructure.i18n.ts`, `devices.api.ts`, `Step2Validate.tsx`, `DeviceDetailDrawer.tsx`)*
- [x] **Tuấn — màn chuyên gia (đã chốt, FE_Design §12.0 c dòng 1–2):** chuyên gia đọc màn vận hành của Farm Owner ở chế độ chỉ đọc, không làm bản sao; khu `/expert/*` chỉ còn việc quyết định: trang chủ là hàng đợi việc (cảnh báo chờ kết luận, mục duyệt, đề xuất, báo cáo chờ kết luận), kết luận cảnh báo, tham số phát hiện + vòng đếm + lịch đếm, ngưỡng/hệ số, báo cáo + kết luận, lịch sử hoạt động; bỏ `/expert/analytics`; các màn quyết định mở cho Farm Owner khi farm chưa có chuyên gia (BR-22).
- [x] **Len:** đổi chữ "PLC" → "Bộ điều khiển" (`farmStructure.i18n.ts`, `ScadaModeBanner`). *(Nhi làm thay theo nhờ của Len, 01/11, `4b3944b`, nhánh `feat/g15-expert-technician-ui`; đổi cả key i18n `banner.controller.*`, `zone.controller`)*
- [x] **Nhi — ma trận quyền (PR đầu tiên của Iteration 2, trước các màn mới):** *(01/11, `9ec3e79`, nhánh `feat/g15-expert-technician-ui`; `OPS_ROLES` thay bằng `FARM_SIDE_ROLES`, `FARM_STRUCTURE_ROLES`, `DEVICE_SETUP_ROLES`, `ALERT_ROLES`, `TECHNICIAN_ONLY`; `/dashboard/scada` (relay) giữ riêng Farm Owner; chuông thông báo theo `/alerts`; sidebar chuyên gia thêm nhóm "Vận hành (chỉ đọc)"; test `constants/roles.test.ts`; có sửa file Farm Owner của Len để ẩn nút ghi với Domain Expert — `FarmOwnerHarvestPage`, `HarvestTable`, `HarvestDetailModal`, `FarmOwnerDeviceDetailPage` — Len duyệt)* đồng bộ route, menu và nút theo Report 3 §2.4 (hiện `OPS_ROLES = FARM_OWNER, TECHNICIAN, ADMIN` dùng cho `/devices`, `/alerts`, `/farms`, `/onboarding`, `/ota`, `/stream/:id`; `HARVEST_ROLES` còn Admin):
  - `/dashboard`, `/analytics`, `/vision`: Farm Owner; Domain Expert chỉ đọc qua chính các trang đó (`FARM_SIDE_ROLES`);
  - `/harvests`: Farm Owner ghi, Domain Expert chỉ đọc, bỏ Admin;
  - `/farms`: Farm Owner quản lý, Domain Expert chỉ đọc, Technician chỉ xem cấu trúc mọi farm, bỏ Admin;
  - `/devices`: Farm Owner, Technician; Domain Expert chỉ đọc; bỏ Admin;
  - `/onboarding`: Farm Owner và Technician; `/ota`: chỉ Technician;
  - `/alerts`: Farm Owner xem và xác nhận; Technician chỉ cảnh báo thiết bị; Domain Expert dùng hàng đợi kiểm chứng; bỏ Admin;
  - Admin chỉ dùng `/system/devices`, `/system/health`, `/system/settings`, `/system/audit-log`, `/users`, `/account-requests`;
  - sửa `constants/roles.ts` (`OPS_ROLES`, `HARVEST_ROLES`, `MENU_ACCESS`), sidebar, `RequireRole` ở `routes/*.tsx`; test Vitest cho bảng role → route.
- [x] Đóng DF-5 (Tuấn: bỏ dữ liệu giả của màn chuyên gia, nối API thật; chuyển thư mục domain-expert/ theo FE_Design §12, 01/11).

### G-16 — Mobile đủ phạm vi phiếu (P0-Demo cho luồng Farm Owner, P1 phần còn lại) — Len (toàn bộ màn Farm Owner), Tuấn (màn chuyên gia)

Thứ tự:

1. **Len:** đăng nhập (đổi mật khẩu lần đầu), lưu token an toàn, điều hướng theo role, `off*` socket khi unmount — làm trước, các bước sau dựa vào.
   - *(Len, đã có từ PR #127: đăng nhập, đổi mật khẩu tạm, token trong SecureStore, tab theo `roleTabs.ts`, gỡ socket khi rời màn; 11/11 listener socket sống qua lần đăng nhập lại)*
2. **Len:** FCM (G-10).
   - *(Len, xem G-10: lấy FCM token sau đăng nhập, gỡ khi đăng xuất, bấm push mở đúng cảnh báo / báo cáo / chuông — 11/11; `app.config.js` đọc `google-services.json`, kênh `alerts` — 12/11. Còn chờ ngoài mobile: project Firebase, `google-services.json` trên EAS, rồi đo NFR-02)*
3. **Len:** dashboard số đo hiện tại + chế độ relay.
   - *(Len, đã có từ PR #127: Trang chủ, màn nhà với số đo hiện tại, chế độ từng relay)*
4. **Len:** cảnh báo: danh sách, chi tiết, xác nhận, `DISMISSED`.
   - *(Len, danh sách, chi tiết, xác nhận, đã đóng gồm `DISMISSED` có từ PR #127; 11/11 nhánh `feat/g20-farm-technician`: chuông hai mục Thông báo | Cảnh báo chưa xác nhận là màn riêng ẩn thanh tab, số realtime qua `NOTIFICATION_NEW`/`ALERT_NEW`, tải lại khi socket nối lại; chi tiết cảnh báo có khung kết luận chuyên gia và lịch sử xử lý; trang chi tiết thông báo kèm Hoạt động chuyên gia ghi rõ chỉ số cũ → mới)*
5. **Len:** can thiệp tay có xác nhận (G-06).
   - *(Len, xem G-06: giới hạn bơm và hộp xác nhận 03/11, hạn và huỷ theo từng relay 10/11)*
6. **Len:** setup QR (G-09).
   - *(Len, xem G-09: quét nhãn 01/11; mã tầng, hướng dẫn Wi-Fi, tiến trình 11/11)*
7. **Len:** trạng thái ngày + chấm điểm (G-11). *(Len, 11/11: xong phần Farm Owner; 12/11: Farm Technician — xem G-11)*
8. **Len:** phân tích số đếm, live stream HLS (`expo-video`, token 60 giây; phát tại chỗ theo camera của House, không dùng route riêng).
   - *(Len, đã có từ PR #127: tab Phân tích (Đàn chim, Môi trường, Điều khiển, Sản lượng, Báo cáo), live stream HLS phát tại chỗ theo camera của nhà)*
9. **Len:** báo cáo. *(Len, 11/11: báo cáo theo nhà ở tab Báo cáo — xem G-11)*
10. **Len:** thu hoạch.
   - *(Len, 16/11, nhánh `feat/g26-harvest-cycles`: `817d0f2b`, `e89558f4`, `e430096e` — màn `harvests/` các lần thu của một nhà, `HarvestRunSheet` ghi / sửa / xoá lần thu (3 loại yến, mỗi loại một lô), kỹ thuật viên chỉ sửa lần thu `DRAFT` của mình, sản lượng chỉ tính lô đã xác nhận (BR-43); xem G-26 ở `todo-final-scope.md`. Xác nhận lô `DRAFT` ở web (Nhi))*
11. **Tuấn:** màn chuyên gia (hàng đợi việc, kết luận cảnh báo, tham số).
   - *(Len, 15/12, nhánh `feat/mobile-web-parity`, so màn chuyên gia với web: lọc Trang trại › Nhà ở phiếu công việc, bảo trì, khuyến nghị; thẻ Xử lý sự cố và lọc từng trạng thái phiếu; bốn tab bảo trì; gợi ý hệ số và giá trị mặc định ngay trong cài đặt nhà; thời tiết ngoài trời; chia sẻ CSV các ngày sức khoẻ; ngày kích hoạt thiết bị; chưa thử trên máy)*
12. **Len:** app của Farm Technician (cảnh báo nhà được gán, Work Order, checklist, kiểm tra tại chỗ, chấm điểm hằng ngày, vòng đếm, nhập thu hoạch): bước chi tiết ở `todo-final-scope.md` (G-20, G-21, G-22, G-11, G-12, G-26).
   - *(Len, 13/11, nhánh `feat/g21-work-orders`, phần G-21 theo api-spec của Kiệt: kỹ thuật viên xác nhận cảnh báo của nhà được giao (`acknowledgeAlert` mở cho `FARM_TECHNICIAN`), cảnh báo thiết bị có ô nguyên nhân tại chỗ không bắt buộc (`cause`, ALERT-FR-018); chi tiết cảnh báo hiện nguyên nhân tại chỗ, lúc đã báo chủ trại, khung "Kiểm tra tại chỗ" và Work Order của cảnh báo; thợ được giao nhà có nút "Trả lời kiểm tra tại chỗ" — chọn điều quan sát được, ghi chú, 1 ảnh (`POST /alerts/{id}/onsite-check`, multipart khi có ảnh, EXPERT-FR-021); màn `work-orders` (Giao cho tôi / Đang mở / Đã đóng, phân trang theo `meta`) và `work-orders/[id]` (nguồn, nhà, cảnh báo gốc, các mốc, nguyên nhân, việc đã làm, ảnh, lịch sử) với "Bắt đầu làm" (OPEN) và "Báo đã làm xong" (IN_PROGRESS: nguyên nhân bắt buộc với cảnh báo thiết bị, việc đã làm, tối đa 5 ảnh chụp bằng `expo-camera`); khối "Work Order" ở Trang chủ; bấm thông báo / push `work_order` mở đúng Work Order; 409 thì báo và tải lại. Duyệt, mở lại, huỷ, giao lại ở web (Nhi). Còn chờ: G-21 backend merge vào `develop`; chạy thử trên máy với tài khoản thợ)* *(Len, 14/11, sửa theo review PR #155: thêm `health_day` vào enum thông báo, bấm thông báo / push mở `health/[dayId]`; làm mới khi 409 chuyển vào `onError` của `useStartWorkOrder`, `useCompleteWorkOrder`, `useAnswerOnsiteCheck`, `useAcknowledgeAlert`; sheet xác nhận trong chi tiết cảnh báo chỉ mount khi mở nên không mang nguyên nhân, ghi chú cũ sang lần sau; chụp ảnh lỗi thì báo trên khung camera; route chi tiết Work Order tra nhà qua `useZoneDirectory`, mốc thời gian qua `getWorkOrderMilestones`; nút chụp ảnh dùng variant mới `outline` của `Button`, nút bỏ ảnh đủ vùng chạm 44; yêu cầu kiểm tra thiếu khoá `observation` vẫn là đang chờ (`isOnsiteCheckAnswered`, có test); câu xin quyền camera iOS ghi cả chụp ảnh tại chỗ; theo review lần 2: sheet xác nhận, trả lời kiểm tra tại chỗ, báo xong không đóng được trong lúc đang lưu, để không mất câu báo kết quả)* *(Len, 15/11, sửa theo review PR #155 của 6edc259b: chạm Work Order trong chi tiết cảnh báo đóng sheet trước khi mở màn (`onLeave`); sheet báo xong trừ ảnh đã gửi ở lần trước khi bị mở lại (`getRemainingPhotoSlots`), câu lỗi 400 nói cả giới hạn số ảnh và tải lại Work Order; câu sau khi gửi, câu báo xong và mốc chờ duyệt không nói "giữ phục hồi 10 phút" / "dữ liệu đã phục hồi" với `ACTUATOR_FAULT`, `SPEAKER_FAILURE` và Work Order không gắn cảnh báo (`hasRecoveryCheck`); thông báo Work Order/cảnh báo, `ALERT_NEW` và socket nối lại làm mới `['work-orders']`, chi tiết Work Order luôn tải bản mới khi mở. Còn chờ: ảnh chụp các màn mới trên máy cho PR; `PHOTO_QUALITY = 0.5` chưa có ở Report 3 §4.5 (Bảo))* *(Len, 15/11, theo review PR #155 của 1dbded1f: thêm `UNEXPECTED_RESTART` vào loại không kiểm được phục hồi như backend `9a1a04c4` (có test); số phút kiểm phục hồi trong sheet báo xong lấy từ hằng `RECOVERY_VERIFY_MINUTES` (BR-41); nút Gửi tắt vì ảnh vừa chụp vượt chỗ còn lại thì nói cần bỏ mấy ảnh. Còn chờ: ảnh chụp trên máy thật, thử chạm Work Order trong sheet cảnh báo trên iOS; huỷ từ VERIFYING là thao tác của chủ trại trên web)*
   - *(Len, 14/11, nhánh `feat/g22-maintenance`, phần G-22 theo api-spec của Kiệt (OPS-FR-005…008): đưa 7 commit mobile G-21 của Len sang nhánh này (merge cả nhánh g21 vướng conflict ở file backend, web, tracking của người khác); Work Order phòng ngừa có khối "Checklist bảo trì" — chạm từng mục để ghi Đạt / Hỏng, ghi chú, 1 ảnh (`PUT /work-orders/{id}/checklist`, multipart khi có ảnh), mục Hỏng báo trước và có lối mở Work Order sửa chữa đã mở từ nó, nút "Báo đã làm xong" chỉ bấm được khi đủ mục (BR-41), sheet báo xong của Work Order phòng ngừa bỏ ô nguyên nhân; màn `maintenance` (Cần bảo trì / Tất cả kế hoạch, theo `GET /maintenance/due` và `/maintenance/plans` phân trang): thiết bị, nhà, tiến độ giờ chạy hoặc số lần đóng cắt từ `relay_usage` của controller (DS-13: bộ đếm và mốc đến hạn) hoặc hạn kế tiếp, đến hạn từ ngày nào, trạng thái (quá hạn cam — DS-14), số Work Order phòng ngừa đang mở; sheet kế hoạch: chu kỳ, nguồn, checklist mẫu, lịch sử ghi bảo trì / hiệu chuẩn; khối "Bảo trì đến hạn" ở Trang chủ. Ghi bảo trì, hiệu chuẩn = chủ trại duyệt Work Order phòng ngừa trên web (backend không có route ghi tay). Chữ trên màn tiếng Việt gọi Work Order là "phiếu công việc" như web; ba khối "Việc chờ bạn", "Phiếu công việc đang mở", "Bảo trì đến hạn" ở Trang chủ xếp sát nhau thành một nhóm. Còn chờ: chạy thử trên máy với tài khoản thợ, ảnh chụp cho PR)* *(Len, 15/11, theo review PR #157: báo xong phiếu phòng ngừa bị 422 thì báo còn mục checklist chưa ghi, không báo thiếu nguyên nhân; mốc chờ duyệt của phiếu phòng ngừa ghi "Chuyển chờ duyệt" thay vì "Dữ liệu đã phục hồi"; giới hạn ghi chú mục checklist dẫn nguồn Report 3 §4.5)*
   - *(Len, 15/12, nhánh `feat/mobile-web-parity`, so màn kỹ thuật viên với web: biểu đồ dự báo trong cảnh báo "Sắp vượt ngưỡng" (chủ trại cũng thấy), giai đoạn nhà và thời tiết ngoài trời ở màn nhà, kế hoạch bảo trì đã xoá, chia sẻ CSV các ngày sức khoẻ; phần lắp đặt ghi ở `todo-closed-loop-1205.md` M-3, trang Thiết bị ở `todo-device-pages-by-role-1128.md` M-1. Chạy e2e trên máy ảo Pixel_9 (Expo Go, DB local `swiftletcare_mobile_e2e`, 16/12): `e2e-technician-pages` (12 bài: mỗi trang kỹ thuật viên có ở web mở được từ app với đủ khối, ‹ về đúng màn, chạm hai lần không chồng màn, không hiện việc của role khác như hệ số mờ, tham số phát hiện, So sánh nhà, Thành viên farm) và `flow7` (7 bài ghi dữ liệu, đọc lại qua API: kênh thông báo theo mức, trả lời kiểm tra tại chỗ, checklist phiếu bảo trì và nút báo xong còn khoá khi thiếu mục, lần thu DRAFT ghi / sửa / xoá còn lần thu đã xác nhận chỉ xem, chấm ngày, nhận máy và báo thiếu ở kế hoạch lắp đặt, thêm camera bằng mã trên nhãn rồi gỡ kèm lý do) đạt, trừ bài Thiết bị của `e2e-technician-pages`: danh sách, bảng chi tiết và Dời, thay hay gỡ đã đạt, bước Thêm thiết bị (bảng chọn nhà ghi tên farm phía trước) và lọc một nhà chưa chạy lại được vì máy ảo treo (Metro đọc cache lỗi, Expo Go mở quá chậm khi adb bị gọi `dumpsys` liên tục); sửa 4 lỗi app tìm ra khi chạy: trang Tài khoản của kỹ thuật viên thiếu dòng Cài đặt thông báo; lý do "Thiếu dữ liệu" của trạng thái ngày hiện sai ở cả ba vai (giờ mất số đo môi trường thành "dưới  %", nhà chưa có camera hay camera mất kết nối đều thành "thiếu phiên sáng"); câu ở danh sách bảo trì còn bảo chủ trại đặt chu kỳ trên web; câu đọc màn hình của dải đàn chim nói mở Phân tích trong khi mở tab Lịch sử. Không chạy được ở môi trường e2e: video xem lại phiên (backend e2e không có máy chủ video), điều khiển relay và khởi động lại (cần bộ điều khiển trực tuyến qua MQTT))*
   - *(Len, 15/12, nhánh `feat/mobile-web-parity`, so màn chủ trại với web: chia sẻ CSV các ngày sức khoẻ và thu hoạch; thu hoạch xem "Tất cả nhà" của trang trại, người ghi và số liệu trước thu (chuyên gia cũng thấy); biểu đồ NH3, CO2 và quy mô đàn ở Phân tích (cả ba vai); thời tiết ngoài trời và sản lượng tháng ở màn nhà; phần lắp đặt ghi ở `todo-closed-loop-1205.md` M-3, trang Thiết bị ở `todo-device-pages-by-role-1128.md` M-1. Chạy e2e trên máy ảo Pixel_9 (Expo Go, DB local `swiftletcare_mobile_e2e`): `e2e-owner-pages` (11 bài, mỗi trang chủ trại của web mở được, ‹ về đúng màn, chạm hai lần không chồng màn), `flow6` (thu hoạch ghi / sửa / CSV / xoá và xác nhận lần thu DRAFT, chấm ngày, khuyến nghị, kế hoạch bảo trì, kế hoạch lắp đặt tới phiếu lắp, thêm và xoá nhà, khu vực), `flow1`, `flow2`, `flow4`, `flow5`, `e2e-roles-navigation`, `e2e-technician` đều đạt; sửa 4 lỗi app tìm ra khi chạy: chạm hai lần chồng hai màn (`dangerouslySingular`), ô kiểm chứng cảnh báo ở Trang chủ mở nhầm farm (`pickVerdictFarmId`), lần thu DRAFT của kỹ thuật viên 5 phút sau mới hiện, xoá nhà xong đứng ở "Không tìm thấy nhà yến"; `flow3` và bài BR-22 của `flow6` bỏ qua vì EMQX xác thực thiết bị qua backend cổng 3000, không đọc DB e2e)*

Phân quyền trên mobile (backend vẫn là lớp chặn chính, nhưng app không hiện màn hay nút không được phép):
- Farm Owner và Farm Technician (chỉ nhà được gán) xác nhận cảnh báo và bật/tắt relay (từ 09/11/2026, Report 3 §2.4);
- Domain Expert chỉ đọc vận hành, được kết luận cảnh báo, chỉnh tham số, viết kết luận;
- Farm Owner chỉ làm thay quyết định của chuyên gia khi farm chưa có Domain Expert (BR-22);
- Admin không dùng mobile (đăng nhập bằng role này thì báo dùng web).

### G-17 — Staging (P0-Demo) — cả team, Bảo chịu trách nhiệm chính; điều kiện DS và test E2E: chủ từng workflow

- [ ] **Bảo:** VPS, `deploy/docker-compose.staging.yml`, Nginx + Certbot (`nginx.conf`: HTTPS, `stream` 8883 MQTT, 8322 RTSPS), file auth/authz EMQX, AI node nối vào staging, rollback theo tag. *(18/11/2026, nhánh `chore/g17-staging`: compose, `deploy/nginx/` (build web + Nginx, template HTTPS và `stream`), `deploy/staging-cert.sh`, `backend/Dockerfile`, `deploy/.env.staging.example`; một tên miền; file lưu ở volume backend vì ảnh MinIO không còn phát; backend không ghi log `/internal/*`. Chạy thử trên máy với `DOMAIN=localhost` (`docs/deploy/staging.md` §3). Còn: thuê VPS, tên miền, AI node và ESP32 nối vào.)*
- [ ] **Kiệt:** ~~Dockerfile backend, `.env.staging.example`~~ (Bảo làm cùng compose, 18/11 — Kiệt xem lại), chạy migration và seed trên staging, `mongodump` hằng ngày chép ra ngoài VPS. *(Bảo làm thay, 18/11/2026: `deploy/staging-backup.sh` giữ 7 bản, chép ra ngoài bằng rclone; lệnh cron và khôi phục ở `docs/deploy/staging.md` §3. Còn: `rclone config` trên VPS khi có VPS.)*
- [ ] **Nhi:** ~~Dockerfile và bản build web~~ (Bảo làm trong `deploy/nginx/Dockerfile`, 18/11 — Nhi xem lại `VITE_*`); kiểm tra nhanh các màn Farm Owner và Admin trên web staging sau mỗi lần triển khai.
- [ ] **Len:** bản build mobile (EAS profile `preview`) trỏ tới staging *(Bảo làm thay, 18/11/2026: profile `preview` dùng môi trường EAS `preview`, ba biến `EXPO_PUBLIC_*` ghi ở `staging.md` §3; MediaMTX bật HLS và Nginx chuyển `/hls`, trước đó HLS tắt nên live stream mobile không chạy ở đâu cả; đã thử HLS bằng luồng ffmpeg trên staging chạy trên máy. Còn: đặt biến trên EAS và build khi có tên miền)*; kiểm tra nhanh đăng nhập, push và các màn Farm Owner trên mobile.
- [ ] **Tuấn:** kiểm tra nhanh màn chuyên gia và màn thiết bị của Admin; chạy bộ E2E trên staging trước mỗi buổi tổng duyệt.
- [x] Seed demo đủ 22 kịch bản Phụ lục A2 (Kiệt, Bảo), theo điều kiện chủ workflow ghi. *(Bảo, 18/11/2026, nhánh `feat/g17-demo-seed`: Phụ lục A2 nay có 16 kịch bản; `npm run seed:demo` dựng điều kiện đầu của DS-01…16 qua service thật, `npm run job:run` chạy ngay các job của bước "chạy job"; bảng chạy từng DS ở `docs/deploy/staging.md` §5. DS-01, 05, 06 còn cần ESP32, AI node thật.)*
- [ ] Test E2E Playwright cho từng DS (chủ workflow; FE_Design §13.17); Bảo thêm job E2E vào CI (test chỉ được tính là tự động khi chạy trong CI, hướng dẫn mục 9.4) và đọc kết quả JUnit vào Report 5 (`gen_report5.py --playwright`); PR cài Playwright ghi tên và phiên bản vào dòng Testing của Report 4 §3 (Technology Declaration). *(Phần của Bảo xong 17/11/2026, nhánh `test/g17-e2e-playwright`, PR #165: Playwright 1.64.1, `frontend/playwright.config.ts`, job CI `e2e` (MongoDB, backend đã seed, web), test đăng nhập từng role `e2e/login.spec.ts`, `gen_report5.py --playwright` với loại nguồn `E` trong `tc.py` (tên test phải có nguyên văn trong file spec), dòng Testing của Report 4 §3. Còn: test DS của từng chủ workflow, `e2e/ds-xx.spec.ts`.)* *(Bảo viết thay các chủ workflow, 18/11/2026: 7 file `e2e/ds-*.spec.ts`, 13 test cho DS-02, 03, 04, 07–16 qua API của web trên dữ liệu `seed:demo`; job CI `e2e` chạy thêm `seed:demo`. DS-01, 05, 06 cần thiết bị thật; kiểm màn hình từng DS vẫn làm tay ở tổng duyệt.)*
- [ ] Theo `docs/deploy/staging.md`; mỗi người ghi phần mình vào đó (Bảo duyệt), để ai cũng trả lời được "staging hỏng thì làm gì" ở phần mình. *(Bảo viết bản đầu cho cả 5 người, 18/11/2026: `staging.md` §6; mỗi người đọc lại và sửa phần mình.)*

### G-18 — Việc nhỏ (P2) — Kiệt

- [x] ENV-FR-007: bắt buộc nguồn khi Admin đổi ngưỡng mặc định (422). *Backend xong (Kiệt, 13/11, nhánh `feat/g18-small-rules`, spec 302f36f7, code 56cd7a51): `source` phải chứa mã mục REF-5 (`TL-xxx`, `MC-xxx`), audit ghi cũ, mới, nguồn; `GET` trả nguồn và lịch sử đổi (SYSTEM-FR-002). Còn ô nguồn trên trang Admin web (Nhi).* *(Web xong — Bảo làm thay Nhi, 18/11/2026, nhánh `feat/g02-web-owner-accounts`: ô nguồn có kiểm mã REF-5 ở modal ngưỡng mặc định, dùng cho cả "Lưu" và "Khôi phục mặc định gốc"; trước đó mọi lần lưu bị 422.)*
- [x] HARVEST-FR-001: số tổ, khối lượng > 0, ngày không ở tương lai. *Backend xong (Kiệt, 13/11, d9140f82): kiểm lúc tạo và lúc sửa (422), ngày sau hôm nay theo giờ VN bị chặn.*
- [x] (Tùy chọn) ENV-FR-026; device ID lấy từ MAC. *ENV-FR-026 xong (Kiệt, 13/11, 56cd7a51): báo trong app cho chuyên gia (Farm Owner nếu farm chưa có chuyên gia) các zone khác mặc định mới. Device ID từ MAC không làm: đổi định danh firmware, provisioning và QR nhãn.*

### G-20 — Farm Technician thay vai Technician cũ (P1, phạm vi cuối 09/11/2026) — Kiệt (backend), Tuấn (console thiết bị của Admin), Len (đăng nhập technician trên mobile), Nhi (màn gán nhà)

- [x] Đổi `TECHNICIAN` (mọi farm, lệnh từ xa) thành `FARM_TECHNICIAN`: thành viên farm, chỉ thao tác trên nhà được gán (AUTH-FR-004, 005, 013); enum đổi ở cả backend, web, mobile, `migrate:*` cho dữ liệu cũ. *Backend xong (spec a6fbf9c, code f9d9522, Kiệt làm thay Bảo): enum, quyền theo nhà, `migrate:farm-technician` (tài khoản cũ chưa vào farm nào); web xong (`f9364593` + `a527ace2`, `4621428f` — Tuấn, Nhi); còn enum và màn hình mobile của Len.* *(Mobile — Len, 11/11, nhánh `feat/g20-farm-technician`: enum `FARM_TECHNICIAN` ở `types`, nhãn "Kỹ thuật viên nhà yến"; thợ đăng nhập được với 5 tab như Farm Owner (`roleTabs.ts`), chỉ thấy nhà được giao, chưa được giao thì báo "Bạn chưa được giao nhà nào"; quyền theo Report 3 §2.4 trong `permission.utils.ts` (điều khiển tay, cài thông báo, chuông, push); Farm Owner mời được kỹ thuật viên; chính sách quyền riêng tư cập nhật. Tạm ẩn với thợ tới khi backend mở: xác nhận cảnh báo, báo cáo sức khỏe, bằng chứng, gợi ý hệ số (backend G-20 trả 403); chưa thử với tài khoản thợ thật)*
- [x] Lệnh từ xa và OTA chuyển sang console thiết bị của Administrator (FARM-FR-009, 013); Farm Owner và technician của nhà được RESTART. *Backend xong (f9d9522): Admin mọi lệnh ở mọi farm, Farm Owner và thợ chỉ RESTART (lệnh khác 403), lệnh của Admin/thợ báo Farm Owner; console thiết bị của Admin trên web xong (Tuấn, 10/11, `f9364593` + `a527ace2`, cùng `4621428f`: `/devices`, `/alerts`, `/ota` ở `AdminLayout`, `PUSH_CONFIG` và `/ota` chỉ `ADMIN`, `AudioTracksModal` chuyển sang `FARM_OWNER`, bỏ tạo tài khoản Technician ở Admin).*
- [x] Gán technician vào nhà; lịch trực (AUTH-FR-014, O — làm sau cùng). *Gán xong ở backend (f9d9522): `PUT/DELETE /farms/houses/:houseId/technicians/:userId`, 1 thợ chính mỗi nhà; màn gán trên web xong (Nhi, 11/11, `b1b0eb3f`, tab "Thành viên farm" của trang nhà); câu chữ web còn nói Kỹ thuật viên lắp đặt, dời thiết bị, cập nhật firmware đổi theo Report 3 §2.4 (Nhi, 11/11). Còn lịch trực (backend và màn).* *(Lịch trực backend xong: `a86b9d0` spec, `8288724` code; màn lịch trực trên web xong — Nhi, 11/11, chi tiết ở `todo-final-scope.md` G-20.)*

### G-21 — Định tuyến, leo thang, Work Order (P0-Demo cho WF-02) — Kiệt (backend), Len (mobile technician), Nhi (duyệt trên web)

- [x] `alertRouting.service` + `alertEscalation.job` mỗi phút (ALERT-FR-017, BR-40); CRITICAL luôn tới ít nhất một kênh ngoài app (ALERT-FR-005). *(Kiệt, 13/11, nhánh `feat/g21-work-orders`: spec `ef5dd71`, code `ba35b7a`; sửa sau review #155 `92feede9`: cảnh báo xác nhận lại tới thợ, nhà không có thợ chính vẫn tới thợ)*
- [x] Kiểm tra tại chỗ cảnh báo suy luận: backend yêu cầu Farm Technician của nhà kiểm tra trước khi chuyên gia kết luận, cảm biến hỏng mở Work Order ngay (EXPERT-FR-021). *(Kiệt, `ba35b7a`, `92feede9`; màn trả lời trên mobile: Len; hiện trong bằng chứng của chuyên gia: Tuấn)*
- [x] Work Order: mở tự động theo BR-39, start, done kèm nguyên nhân và ảnh (ALERT-FR-018), `recoveryCheck.job` (BR-41), duyệt, mở lại, huỷ; MTTA/MTTR (OPS-FR-009). *(Kiệt, `ba35b7a`; sửa sau review #155 `d5650466`: kiểm phục hồi theo từng loại cảnh báo, tái phát lúc chờ duyệt; màn thợ: Len; duyệt trên web: Nhi)*
- [x] Test TC-F23, TC-F24, TC-ST WorkOrder (Report 5) viết cùng PR. *(`alertRouting`, `workOrderLifecycle`, `onsiteCheck`, `opsMetrics` test; nguồn trong `report5/tc.py` từ `c86af76`)*

### G-22 — Bảo trì phòng ngừa (P1) — Kiệt (backend), Len (mobile), Nhi (web)

- [ ] *(Kiểm 18/11/2026: backend, web `/maintenance` và mobile checklist, kế hoạch, ghi bảo trì đều đã merge; giờ chạy xác nhận bằng dòng điện xong 18/11/2026 ở nhánh `feat/g22-run-hours-current` (firmware 2.3.1 + backend); còn thử trên board rev B2.)* Kế hoạch theo giờ chạy, số lần đóng ngắt, lịch; checklist; `runHours.job` từ thời gian relay ON, xác nhận bằng dòng điện nếu bộ điều khiển đo được (BR-45); `maintenanceDue.job`; ghi bảo trì, hiệu chuẩn (OPS-FR-005…008). *(Mobile — Len, 14/11, nhánh `feat/g22-maintenance`: checklist kèm ảnh trong phiếu công việc phòng ngừa (Đạt / Hỏng, ghi chú, 1 ảnh; Hỏng mở phiếu sửa chữa; đủ mục mới báo xong), màn Bảo trì (kế hoạch đến hạn / quá hạn, tiến độ giờ chạy hoặc hạn kế tiếp, lịch sử ghi bảo trì và hiệu chuẩn), khối "Bảo trì đến hạn" ở Trang chủ — chi tiết ở G-16 bước 12. Ghi bảo trì, hiệu chuẩn là chủ trại duyệt phiếu phòng ngừa trên web. Còn chờ: chạy thử trên máy, ảnh chụp cho PR)*

### G-23 — Bù theo thời tiết (P1) — Bảo (firmware, backend), Tuấn (màn luật)

- [x] Lấy dự báo Open-Meteo; luật theo nhà (ENV-FR-030); `weatherCompensation.job`; topic retained `compensation`; firmware cộng offset có hạn, 0 khi offline 2 h (ENV-FR-028, 029, BR-38); test native + jest. *(Bảo, 12/11/2026, nhánh `feat/g23-weather-compensation`, PR #152: backend + firmware 2.2.0; backend 693/693 test, `pio test -e native` 84/84, `esp32dev` và `esp32prod` build được; **chưa thử trên board**. Dự báo lấy thẳng từ Open-Meteo trong `weatherCompensation.service`, không chờ `weather.job` của G-11; job chạy phút 10 mỗi giờ. Màn luật: Tuấn, 14/11, `b1819a03`. Sửa theo review 14/11 (16/11): chốt bơm khô theo nhu cầu của bộ mờ trước offset, không bù dương khi ẩm ≥ `humidity_max`, tin tới trước NTP được giữ chờ, job cô lập lỗi từng nhà; `pio test -e native` 98/98.)*

### G-24 — Tri thức: giai đoạn nhà, hồ sơ cấu hình, luật khuyến nghị (P1) — Bảo (backend), Tuấn (web)

- [ ] FARM-FR-014, EXPERT-FR-014…019; job đánh giá luật hằng ngày và đo hiệu quả (BR-42). *(Hồ sơ cấu hình EXPERT-FR-014, 015 xong: Bảo, 12/11/2026, PR #153. Giai đoạn nhà FARM-FR-014 trong PR #126 của Kiệt. Luật khuyến nghị EXPERT-FR-016…019 xong: Bảo, 16/11/2026, PR #163; màn hình web luật và khuyến nghị: Nhi, 17/11/2026, cùng PR. Còn 3 luật thật từ phỏng vấn.)*

### G-25 — Farm overview, so sánh nhà, điện năng, xu hướng đàn (P1, It. 3) — Bảo (backend), Nhi (web)

- [ ] ANALYTICS-FR-002, 015…017, VISION-FR-011 (lượng mưa trên cảnh báo), BR-44, 45.

### G-26 — Chu kỳ thu hoạch (P1, It. 3) — Bảo (backend), Nhi (web), Len (nhập trên mobile), Tuấn (kết luận mùa vụ)

- [ ] HARVEST-FR-001…007, EXPERT-FR-020, BR-43; nhập sổ sản lượng các mùa trước của nhà thử nghiệm nếu chủ nhà còn (A-8), không có thì dữ liệu mẫu ghi rõ.

### G-27 — Bộ giả lập thiết bị (P0-Demo, cần cho NFR-03 và demo nhiều nhà) — Bảo

- [x] `simulator/` (Node.js + mqtt.js): đăng ký N thiết bị qua API Admin, publish telemetry, heartbeat, số đếm trên topic riêng; cờ `simulated` hiện trên mọi màn hình (SYSTEM-FR-004).

## 5. Thứ tự đề xuất

> Thứ tự này là của Iteration 2 trước scope cuối. Phần G-20…G-27 làm theo thứ tự và lịch tuần ở `todo-final-scope.md` §2.

1. **Trước tag `review-2`:** mục 0.3 (PR A G-01, PR B phần P0 của G-02, hồ sơ) → merge → Bảo chạy CI đủ module bằng tay trên commit cuối → gắn tag đúng commit xanh → CI trên tag → sinh Report 5 từ artifact → BM02 → xuất PDF.
2. **Tuần 1 Iteration 2:**
   - Nhi: ma trận quyền web (G-15), rồi nền mobile (G-16 bước 1–2);
   - Kiệt: PR spec cho G-03, G-04, G-10, G-11 (một PR `api-spec.yaml`, Tuấn và Nhi ghi endpoint cần), rồi backend G-05;
   - Bảo: G-07 (nhánh dài, thử trên bàn); chia ngày quay và giao gán nhãn (mục 3);
   - Len: G-15 chữ "PLC", form thu hoạch (G-14), cấu hình Playwright, màn Farm Owner mobile bước 3–4 khi nền mobile xong; *(từ 01/11 Nhi làm thay các việc này theo nhờ của Len, Len duyệt PR; "PLC" xong 01/11, `4b3944b`)*
   - Len, Tuấn, Nhi: gán nhãn trong những ngày chờ API;
   - Tuấn: dời màn chuyên gia sang `domain-expert/`, bỏ dữ liệu giả, trang chủ hàng đợi việc (G-15).
3. **Tuần 2–3:** Kiệt backend G-03 → G-04 → G-11 → G-02 phần P1; Bảo train model, G-10 backend; Tuấn web G-03/G-04 theo spec, trình vẽ vòng đếm (G-12); Nhi màn G-11 web + mobile, in nhãn và setup QR (G-09); Len G-06 web/mobile (sau backend G-06), in mã tầng (G-09); Bảo G-08 sau G-07, G-12 backend, staging (G-17).
4. **Iteration 3:** G-13 (Bảo), G-18 (Kiệt); seed (Kiệt, Bảo) + test E2E từng DS (chủ workflow); đếm tay clip, đánh giá NFR-09; chạy thực địa ≥ 14 ngày, đo NFR (mỗi người số đo của mình); tổng duyệt demo trên staging.
