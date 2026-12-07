# Spec frontend cho luồng khép kín: kết cục phiếu, nhật ký relay, lắp đặt, rà soát đóng cắt (06/12/2026)

Phần web và mobile của các PR W-1…W-4 và M-1…M-4 trong `todo-closed-loop-1205.md` §3. Backend đã xong ở bốn PR: B-1 #374 (G-38), B-2 #375 (G-39, nhật ký relay), B-3 #376 (G-37), B-4 #377 (G-39, rà soát đóng cắt). Hợp đồng API là `docs/api/api-spec.yaml` của từng PR; file này chỉ nói màn nào gọi gì, hiện gì và kiểm gì. Chỗ file này khác api-spec thì api-spec đúng.

## 0. Quy ước chung

### 0.1 Người làm và thứ tự

| PR | Nhánh | Người làm | Chờ merge |
| --- | --- | --- | --- |
| W-1 | `feat/web-technician-visit-outcome` (phần Kỹ thuật viên, chuyên gia), `feat/web-admin-replacement` (phần Quản trị viên) | Tuấn, Nhi | B-1 #374 |
| M-1 | `feat/mobile-visit-outcome` | Len | B-1 #374 |
| W-2 | `feat/web-farm-owner-relay-log` | Nhi | B-2 #375 |
| M-2 | `feat/mobile-relay-log` | Len | B-2 #375 |
| W-3 | `feat/web-farm-owner-installation`, `feat/web-admin-installation` | Nhi | B-3 #376 |
| M-3 | `feat/mobile-installation` | Len | B-3 #376 |
| W-4 | `feat/web-domain-expert-switching-review` | Tuấn (hàng đợi, trang chỉnh tham số), Nhi (thẻ rà soát ở trang Zone) | B-4 #377, W-2 |
| M-4 | `feat/mobile-switching-review` | Len | B-4 #377, M-2 |

Tên nhánh web theo FE_Design 13.13 (`<type>/<module>-<role>-<feature>`). Thứ tự merge backend: #374 và #375 trước, rồi #376 (đổi base sang `develop`) và #377. Không bắt đầu một PR khi PR backend nó chờ chưa vào `develop` (todo-review2 §0.2, quy tắc 4); trước đó chỉ đọc api-spec trên nhánh backend.

### 0.2 Quy tắc áp cho mọi màn dưới đây

- **Chữ trên màn** theo FE_Design §6.2 và §6.4: "phiếu công việc", "Bộ điều khiển", "Camera đếm chim", "Zone", "Kỹ thuật viên", "Chủ nhà yến", "Quản trị viên". Không hiện `_id`, mã enum, mã thiết bị nội bộ dạng ObjectId, mã yêu cầu. Mã thiết bị in trên nhãn (`device_id`, ví dụ `SC-0012`) là chữ người dùng đọc trên máy, được hiện.
- **Hệ i18n theo vai của màn** (frontend/CLAUDE.md "Plumbing"): màn Chủ nhà yến và Kỹ thuật viên dùng từ điển `constants/*.i18n.ts`; màn Quản trị viên và `/domain-expert/*` dùng `src/i18n` với `t()` (tiếng Anh ở `i18n/en.ts`, `en.expert.ts`). File đang dùng hệ nào thì giữ hệ đó.
- **Nhãn enum** khai một lần ở `constants/enumLabels.i18n.ts` (web) và chỗ tương ứng của mobile, các màn dùng lại (FE_Design 6.3). Bảng nhãn ở §1.3.
- **Lỗi API** qua `useApiErrorMessage()`; lỗi trường dùng `ui/FieldError`. Các mã lỗi riêng cần một câu riêng được liệt kê ở từng mục (ví dụ 409 `DEVICE_NOT_IN_PLAN`).
- **Quyền**: ẩn nút API sẽ từ chối, nhưng backend vẫn là nơi quyết; route mới có `RequireRole allow` và một dòng `MENU_ACCESS` (kèm nhãn ở `navigation.i18n.ts`) nếu có mục menu.
- **Ngày giờ**: `formatDateTime`, `formatHourMinute`, `formatStandardDate` (giờ Việt Nam). Backend trả ISO UTC; giờ tròn của biểu đồ relay là giờ tròn UTC, cũng là giờ tròn Việt Nam (+7).
- **Không bịa số**: không có dữ liệu thì khung trống (`ui/ChartEmptyFrame`, `_`). Không tự đặt ngưỡng hay hạn mức ở client; hạn mức đóng cắt đọc từ `budget_per_day` của API.
- **Test** [Nên] cho logic thuần (vitest web, jest mobile): chọn trường theo kết cục, gom dữ liệu biểu đồ, trạng thái dòng kế hoạch. e2e chỉ cho các luồng ghi ở §2.8, §4.7.

## 1. Kiểu và nhãn dùng chung

Sửa cùng lúc `frontend/src/types/` và `mobile/src/types/` theo `backend/src/types/domain.types.ts` (CLAUDE.md gốc, "Shared enums"). PR đầu tiên chạm kiểu nào thì thêm kiểu đó; PR sau dùng lại.

### 1.1 Phiếu công việc (W-1/M-1 thêm, W-3/M-3 thêm `INSTALLATION`)

`workOrder.types.ts` (web và mobile):

```ts
export type WorkOrderStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_PARTS' | 'VERIFYING' | 'AWAITING_APPROVAL' | 'CLOSED' | 'CANCELLED';
export type WorkOrderKind = 'REPAIR' | 'PREVENTIVE' | 'INSTALLATION';
// WorkOrderOrigin thêm 'INSTALLATION' (W-3/M-3)
export type VisitOutcome = 'FIXED' | 'FALSE_ALERT' | 'DEVICE_DAMAGED' | 'NOT_RESOLVED';

// thêm vào interface WorkOrder
outcome: VisitOutcome | null;
false_alert: { measured_value: number; proposed: Record<string, number>; review_id?: string } | null;
damage: { part: string; replaced_on_site: boolean } | null;
replacement: {
  kind: 'SENSOR' | 'CAMERA';
  provisioned_device_id: string | null;
  requested_at: string;
  allocated_at: string | null;
  allocated_by: string | null;
  received_at: string | null;
} | null;
tried_note: string | null;
// W-3/M-3: phiếu lắp đặt
installation_plan_id?: string | null;
installation_line_id?: string | null;
commission_check?: { checked_at: string; missing: string[] } | null;
```

`kind` đang là union viết thẳng trong `WorkOrder` (`'REPAIR' | 'PREVENTIVE'`): tách thành `WorkOrderKind` để dùng lại. Kiểm mọi `switch` theo `status` và `kind` (bảng màu badge, tab lọc, `workOrder.utils.ts`, `WorkOrderStatusLabel` của mobile): TypeScript báo thiếu nhánh nếu dùng `Record<WorkOrderStatus, …>`.

### 1.2 Mục duyệt, đề xuất hệ số, nhật ký relay, kế hoạch lắp đặt

```ts
// ParameterReview (web: types/expert/ hoặc chỗ reviewsApi đang import; mobile: expert.types.ts)
export type ParameterReviewStatus = 'PENDING_REVIEW' | 'ACCEPTED' | 'REVERTED' | 'ADJUSTED' | 'PROPOSED' | 'REJECTED';
export type ParameterReviewKind = 'CHANGE' | 'PROPOSAL';
export type ParameterReviewSource = 'OWNER' | 'TECHNICIAN' | 'FALSE_ALERT_REVIEW';
export interface FalseAlertEvidence {
  alert_id: string; at: string; title: string;
  false_by?: 'REJECTED' | 'NOTHING_UNUSUAL' | 'FALSE_ALERT';
  reading?: Record<string, unknown>;
}
// thêm vào ParameterReview: kind, source?, work_order_id?, alert_id?, evidence?, note?; changed_by thành optional

// CoefficientProposal thêm
source: 'OWNER' | 'SWITCHING_REVIEW';
submitted_by?: …;         // trống khi hệ thống mở
// suggested_values có thể có fuzzy_window_sec
// predicted có thêm switchesMistingNow, switchesMistingSuggested, switchesVentilationNow,
// switchesVentilationSuggested, shortCyclesNow, shortCyclesSuggested

// analytics.types.ts (W-2/M-2)
export type RelayName = 'misting' | 'ventilation' | 'speaker';
export type RelayChangeCause = 'AUTO' | 'MANUAL' | 'OVERRIDE_END' | 'SAFE_STATE' | 'MISTING_LATCH';
export interface RelayEvent { _id; node_id; device_id: string | null; at; relay: RelayName; state: boolean;
  mode: 'AUTO' | 'MANUAL'; cause: RelayChangeCause; temperature: number | null; humidity: number | null;
  demand_pct: number | null; compensation_pct: number | null;
  override: { by_name: string | null; expires_at: string } | null }
export interface RelayHourly { from; to; budget_per_day: { misting: number; ventilation: number };
  hours: { hour: string; relay: RelayName; auto: number; manual: number; forced: number }[];
  offline: { device_id: string | null; from: string; to: string | null }[] }
export interface SwitchingReview { date; from; to; budget_per_day; needs_review: boolean;
  relays: { node_id; device_id: string | null; relay: 'misting' | 'ventilation'; switches: number;
    by_cause: Partial<Record<RelayChangeCause, number>>; auto_switches: number; budget: number;
    over_budget: boolean; on_sec: number; short_cycles: number }[];
  proposal: CoefficientProposal | null; predicted: Record<string, number> | null; reason: string | null }

// installation.types.ts mới (W-3/M-3)
export type InstallationPlanStatus = 'DRAFT' | 'SUBMITTED' | 'ALLOCATED' | 'INSTALLING' | 'COMMISSIONED' | 'CANCELLED';
export type InstallationLineState = 'PLANNED' | 'ALLOCATED' | 'RECEIVED' | 'REPLACEMENT_REQUESTED' | 'INSTALLED' | 'COMMISSIONED';
export interface InstallationPlanLine { index: number; _id; kind: 'SENSOR' | 'CAMERA'; state: InstallationLineState;
  zone_id: string | null; zone_name: string | null; provisioned_device_id: string | null; device_id: string | null;
  received_at: string | null;
  work_order: { _id; status: WorkOrderStatus; photos: number; missing: string[] } | null;
  node: { _id; device_id: string; status: DeviceStatus; first_seen: string | null } | null;
  problem: { kind: 'MISSING' | 'DEFECTIVE'; note: string | null; at: string; device_id: string | null } | null;
  replacement_requested_at: string | null; commissioned_at: string | null }
export interface InstallationPlan { _id; farm_id; farm_name: string | null; house_id; house_name: string | null;
  status: InstallationPlanStatus; note: string | null; return_reason: string | null; cancel_reason: string | null;
  extra_checklist: string[]; created_at; submitted_at; allocated_at; commissioned_at;
  devices: InstallationPlanLine[] }
```

### 1.3 Nhãn (vi; tiếng Anh thêm cùng chỗ)

| Enum | Giá trị → nhãn |
| --- | --- |
| `WorkOrderStatus` | `WAITING_PARTS` → Chờ thiết bị thay |
| `WorkOrderKind` | `INSTALLATION` → Lắp đặt |
| `WorkOrderOrigin` | `INSTALLATION` → Kế hoạch lắp đặt |
| `VisitOutcome` | `FIXED` → Đã xử lý xong · `FALSE_ALERT` → Báo động giả · `DEVICE_DAMAGED` → Thiết bị hỏng · `NOT_RESOLVED` → Chưa xử lý được |
| `InstallationPlanStatus` | `DRAFT` → Nháp · `SUBMITTED` → Chờ cấp máy · `ALLOCATED` → Đã cấp máy · `INSTALLING` → Đang lắp đặt · `COMMISSIONED` → Đã đưa vào vận hành · `CANCELLED` → Đã huỷ |
| `InstallationLineState` | `PLANNED` → Chờ cấp máy · `ALLOCATED` → Đã cấp, chờ nhận · `RECEIVED` → Đã nhận, chờ lắp · `REPLACEMENT_REQUESTED` → Chờ máy thay · `INSTALLED` → Đã lắp, đang kiểm tra · `COMMISSIONED` → Đang vận hành |
| Vấn đề khi nhận | `MISSING` → Không có trong hàng nhận · `DEFECTIVE` → Hỏng khi nhận |
| `RelayChangeCause` | `AUTO` → Tự động · `MANUAL` → Chỉnh tay · `OVERRIDE_END` → Hết chỉnh tay · `SAFE_STATE` → Chế độ an toàn · `MISTING_LATCH` → Khoá phun sương |
| Relay | dùng nhãn relay sẵn có của trang điều khiển (Phun sương, Quạt, Loa) |
| `ParameterReviewStatus` | `PROPOSED` → Chờ quyết định · `REJECTED` → Đã bác (các giá trị cũ giữ nhãn hiện có) |
| Nguồn đề xuất | `OWNER` → Chủ nhà yến · `TECHNICIAN` → Kỹ thuật viên · `FALSE_ALERT_REVIEW` → Hệ thống, cảnh báo giả lặp lại · `SWITCHING_REVIEW` → Rà soát đóng cắt |
| `false_by` | `REJECTED` → Chuyên gia bác · `NOTHING_UNUSUAL` → Kiểm tại chỗ không thấy bất thường · `FALSE_ALERT` → Kỹ thuật viên báo động giả |

Tên nhóm tham số (ngưỡng, hệ số, tham số phát hiện, mức giảm tỷ lệ về tổ) và tên từng khoá: dùng lại nhãn của trang `/domain-expert/tuning` (`constants/thresholds.ts`, `ThresholdColumn`, `DetectionColumn`, `ReturnRateDropCard`), không gõ lại.

## 2. W-1, M-1: kết cục của lần xử lý, máy thay, đề xuất từ hiện trường (B-1)

### 2.1 API

Web `apis/farm-owner/workOrders.api.ts` (file phiếu dùng chung cho các vai trang trại hiện nay), mobile `services/api/workOrder.api.ts`:

| Hàm | Gọi | Ghi chú |
| --- | --- | --- |
| `completeWorkOrder(id, form)` (sửa hàm báo xong đang có) | `POST /work-orders/:id/done`, multipart | Thêm trường `outcome`, `measured_value`, `proposed[<khoá>]`, `part`, `replaced_on_site` (`'true'`/`'false'`), `tried_note`. Không gửi `outcome` = `FIXED` như trước. Phiếu bảo trì và lắp đặt không gửi `outcome` (422) |
| `receiveReplacement(id, deviceId)` | `POST /work-orders/:id/replacement/receive {deviceId}` | 409 khi phiếu không chờ máy, chưa được cấp, hoặc nhãn không phải máy đã cấp |

Web `apis/admin/replacementRequests.api.ts` (mới):

| Hàm | Gọi |
| --- | --- |
| `list({ status, page, limit })` | `GET /admin/replacement-requests?status=OPEN\|ALLOCATED` |
| `allocate(workOrderId, provisionedDeviceId)` | `POST /admin/replacement-requests/:workOrderId/allocate {provisionedDeviceId}` (camelCase) |

Web `apis/domain-expert/reviews.api.ts`, mobile `services/api/expertActivity.api.ts`:

| Hàm | Gọi |
| --- | --- |
| `listReviews({ …, kind })` (thêm tham số) | `GET /expert-activity/reviews?kind=CHANGE\|PROPOSAL&status=…` |
| `applyProposal(reviewId, values?)` | `PUT /expert-activity/reviews/:id/apply {values?}` |
| `rejectReviewProposal(reviewId, note)` | `PUT /expert-activity/reviews/:id/reject {note}` (`note` bắt buộc) |

Hook React Query mới hoặc sửa: `useCompleteWorkOrder`, `useReceiveReplacement` (`hooks/farm-owner/useWorkOrders.ts`), `useReplacementRequests`, `useAllocateReplacement` (`hooks/admin/useReplacementRequests.ts`), `useApplyProposal`, `useRejectReviewProposal` (`hooks/domain-expert/useExpertReviews.ts`). Sau mỗi lần ghi: invalidate chi tiết phiếu, danh sách phiếu, hàng đợi chuyên gia và đếm tab.

### 2.2 Bước báo xong (web: Kỹ thuật viên và Chủ nhà yến; Tuấn)

Sửa `components/features/farm-owner/work-orders/WorkOrderDoneModal.tsx`. Chỉ phiếu `kind = REPAIR` có bước chọn kết cục; phiếu bảo trì và lắp đặt giữ nút báo xong theo checklist như hiện nay.

Đầu modal là nhóm 4 lựa chọn (radio dạng thẻ, mặc định "Đã xử lý xong"). Mỗi lựa chọn chỉ hiện trường của nó:

| Kết cục | Trường | Bắt buộc (khớp backend) | Sau khi gửi |
| --- | --- | --- | --- |
| Đã xử lý xong | Nguyên nhân tại chỗ, ghi chú, ảnh (như hiện nay) | Nguyên nhân khi `alert_type` thuộc loại tự mở phiếu (như hiện nay) | Có cảnh báo: "Đang kiểm bằng dữ liệu"; không có: "Chờ Chủ nhà yến duyệt" |
| Báo động giả | Giá trị đo tại chỗ (số), giá trị đề xuất cho từng tham số của nhóm, ghi chú, ảnh | Giá trị đo, ít nhất một giá trị đề xuất, ít nhất 1 ảnh | "Chờ Chủ nhà yến duyệt"; đề xuất vào hàng đợi chuyên gia |
| Thiết bị hỏng | Bộ phận hỏng (chữ), "Đã thay tại chỗ" (có/không), nguyên nhân khi đã thay, ghi chú, ảnh | Bộ phận, có/không, ít nhất 1 ảnh; nguyên nhân khi đã thay như "Đã xử lý xong" | Đã thay: "Đang kiểm bằng dữ liệu". Chưa thay: phiếu sang "Chờ thiết bị thay", Quản trị viên được báo |
| Chưa xử lý được | Những gì đã thử (chữ) | Có chữ | Phiếu vẫn "Đang làm"; lần thử được ghi vào lịch sử |

"Báo động giả" chỉ hiện khi `alert_type` là `THRESHOLD_BREACH`, `FORECAST_BREACH`, `NOISE_ANOMALY` hoặc `LOW_RETURN_RATE` (phiếu khác bấm vào backend trả 422). Nhóm tham số theo loại cảnh báo:

| `alert_type` | Nhóm | Khoá được đề xuất |
| --- | --- | --- |
| `THRESHOLD_BREACH`, `FORECAST_BREACH` | Ngưỡng của Zone | khoá ngưỡng (`backend/src/utils/thresholds.util.ts#THRESHOLD_KEYS`); gợi ý mở sẵn khoá của chỉ số trong cảnh báo |
| `NOISE_ANOMALY` | Tham số phát hiện của Zone | `DETECTION_TUNING_KEYS` (`detectionTuning.util.ts`) |
| `LOW_RETURN_RATE` | Mức giảm tỷ lệ về tổ của nhà | `return_rate_drop_pct` |

Ô đề xuất hiện giá trị hiện tại bên cạnh (đọc từ zone hoặc nhà như trang Zone đang làm) và dùng khoảng hợp lệ của trang chỉnh tham số (`tuning.utils.ts`) để báo lỗi trước khi gửi; khoá lạ backend trả 400. Chỉ gửi các khoá người dùng đã sửa.

Hàm thuần đặt cạnh modal, `workOrderOutcome.ts` + `workOrderOutcome.test.ts`: `outcomesFor(workOrder)` (những kết cục được chọn), `falseAlertGroupOf(alertType)`, `validateOutcomeForm(outcome, form)` (trả lỗi từng trường theo bảng trên), `toCompleteFormData(outcome, form)`.

### 2.3 Chi tiết phiếu (web; Tuấn cho Kỹ thuật viên, Nhi cho Chủ nhà yến)

`WorkOrderDetailDrawer.tsx`:

- Khối "Kết cục" khi `outcome` có giá trị: nhãn kết cục; Báo động giả thì giá trị đo và các giá trị đề xuất (tên tham số, cũ → đề xuất), cùng trạng thái mục đề xuất nếu `false_alert.review_id` có (nút "Xem đề xuất" mở `/domain-expert/reviews?tab=proposals` cho chuyên gia, hoặc Chủ nhà yến khi trang trại chưa có chuyên gia); Thiết bị hỏng thì bộ phận và đã thay hay chưa; Chưa xử lý được thì `tried_note`.
- Trạng thái "Chờ thiết bị thay": dòng thời gian ba mốc từ `replacement` (Đã yêu cầu `requested_at` · Quản trị viên đã cấp `allocated_at` · Đã nhận `received_at`). Khi `allocated_at` có và `received_at` trống, Kỹ thuật viên và Chủ nhà yến thấy nút "Nhận máy thay": modal gõ mã trên nhãn (web không quét QR), gọi `receiveReplacement`. Lỗi 409 hiện câu của nhóm xung đột, cộng một câu riêng "Mã này không phải máy Quản trị viên đã cấp cho phiếu" (backend không trả mã lỗi riêng; đừng hiện chữ backend). Nhận xong phiếu về "Đang làm": dòng gợi ý "Thay thiết bị ở mục Thêm thao tác của thiết bị, rồi báo xong" với liên kết mở ngăn thiết bị (`DeviceDetailDrawer`, luồng thay sẵn có).
- Chuyên gia chỉ đọc (như hiện nay); Quản trị viên không thấy phiếu.

Danh sách phiếu (`FarmOwnerWorkOrdersPage`, `WorkOrderTable`, `constants/workOrders.i18n.ts`): thêm tab "Chờ thiết bị thay" (`tab.WAITING_PARTS`) và màu badge (tông cảnh báo nhẹ, lấy token sẵn có ở FE_Design 2.10). `HouseOpsMetricsCard` không đổi.

### 2.4 Quản trị viên: yêu cầu máy thay (web; Nhi)

Thêm tab "Yêu cầu máy thay" vào nhóm tab Thiết bị của Quản trị viên (cạnh "Kho thiết bị" và "Cập nhật firmware", `menuCatalog.ts`), route `/system/replacement-requests` (`ADMIN_ONLY`, dòng `MENU_ACCESS`, nhãn `navigation.i18n.ts`), trang `pages/admin/AdminReplacementRequestsPage.tsx`, chữ qua `t()`.

- Hai tab trạng thái: "Chờ cấp" (`OPEN`, mặc định) và "Đã cấp" (`ALLOCATED`). Bảng `DataTable`: Trang trại, Nhà, Loại (Bộ điều khiển / Camera đếm chim), Máy hỏng (`damaged_device_id`), Bộ phận hỏng, Yêu cầu lúc, Máy đã cấp, Cấp lúc. Sắp theo yêu cầu cũ nhất trước (backend đã sắp).
- Nút "Cấp máy" ở dòng chờ: modal chọn một mục kho cùng loại (`deviceStockApi.list({ kind })`, ẩn mục đã thu hồi và đang dùng nếu danh sách có cờ đó; backend kiểm lại và trả 409 khi khác loại, đã thu hồi, đang dùng hoặc đã cấp cho nơi khác). Có ô tìm theo mã nhãn.
- Không có thao tác huỷ yêu cầu (backend không có). Không hiện số đo hay cảnh báo môi trường của nhà (FARM-FR-009).

### 2.5 Hàng đợi chuyên gia: đề xuất từ hiện trường (web; Tuấn)

`DomainExpertReviewsPage.tsx` đang có hai tab `reviews` (thay đổi của Chủ nhà yến) và `proposals` (đề xuất hệ số). Thêm đề xuất tham số (`ParameterReview kind = PROPOSAL`) vào tab "Đề xuất", trên các đề xuất hệ số, cùng bộ lọc trạng thái (Chờ quyết định · Đã áp dụng · Đã bác · Tất cả). Tab "Thay đổi" gọi `listReviews({ kind: 'CHANGE' })` để không lẫn.

Thẻ mới `components/features/domain-expert/reviews/ParameterProposalCard.tsx` (tách khỏi `ParameterReviewCard`, vì hành động khác: áp dụng/bác chứ không chấp nhận/hoàn lại):

- Tiêu đề: "Đề xuất sửa <nhóm>" + Zone hoặc nhà; nguồn (bảng §1.3) và người gửi (`changed_by`; trống = hệ thống).
- Bảng tham số: tên · hiện tại (`old_values`) · đề xuất (`new_values`). Ô đề xuất sửa được trước khi áp dụng (khoảng hợp lệ như trang chỉnh tham số).
- Nguồn từ phiếu (`work_order_id`): giá trị đo tại chỗ và liên kết mở phiếu (ảnh xem trong phiếu). Nguồn `FALSE_ALERT_REVIEW`: danh sách bằng chứng §5.3.
- "Áp dụng" gọi `applyProposal(id, values)` với các giá trị đang hiện; `new_values` rỗng (đề xuất do cảnh báo giả lặp lại) thì nút khoá cho tới khi nhập ít nhất một giá trị (backend trả 422 nếu gửi rỗng). "Bác" mở `ProposalRejectModal` sẵn có (lý do bắt buộc), gọi `rejectReviewProposal`.
- Quyền: `useExpertDecisionRights`: chuyên gia quyết; Chủ nhà yến quyết khi `canDecide` (trang trại chưa có chuyên gia), ngược lại chỉ xem với `ExpertReadOnlyBadge`. 403 từ backend hiện câu nhóm "không có quyền".

Hàng đợi việc (`DomainExpertQueuePage`, `queue.utils.ts`): mục có tiêu đề "Đề xuất sửa …" mở thẳng `/domain-expert/reviews?tab=proposals`; kiểm `queue.utils.test.ts` có ca này.

### 2.6 Mobile M-1 (Len)

- `components/work-order/WorkOrderDoneSheet.tsx`: cùng 4 kết cục và quy tắc trường §2.2; ảnh chụp ngay trong sheet bằng `components/common/PhotoCaptureField.tsx`. Dùng lại hàm thuần cùng tên (`utils/workOrderOutcome.ts` + test jest), chép logic từ web vì hai module không chia sẻ code.
- `TechnicianWorkOrderDetail.tsx` và màn `app/work-orders/[workOrderId].tsx`: khối kết cục và dòng thời gian máy thay như §2.3. Nút "Quét nhãn máy thay" mở `components/farm/settings/QrScanner.tsx`, lấy mã thiết bị từ chữ QR của nhãn (cùng cách `AddDeviceSheet` tách mã và khoá; chỉ gửi mã, không gửi khoá), gọi `receiveReplacement`. Có ô gõ tay dự phòng khi nhãn mờ.
- `WorkOrderStatusLabel.tsx`, `TechnicianWorkOrderList.tsx`: trạng thái "Chờ thiết bị thay" và bộ lọc.
- `app/pending-tasks/index.tsx`, `components/review/ExpertQueueSections.tsx`: nhóm "Đề xuất" có cả đề xuất tham số; sheet mới `components/review/ParameterProposalSheet.tsx` (áp dụng có sửa giá trị, bác có lý do; `ReviewDecisionSheets.tsx` có sẵn sheet lý do thì dùng lại). Chủ nhà yến trên trang trại chưa có chuyên gia cũng thấy nhóm này (cùng điều kiện như màn đang dùng cho đề xuất hệ số).

### 2.7 Kiểm khi xong W-1/M-1

- Đủ 4 kết cục trên một phiếu sửa chữa có cảnh báo; Báo động giả bị khoá trên phiếu `NODE_OFFLINE`.
- Thiết bị hỏng chưa thay → Quản trị viên thấy yêu cầu → cấp → Kỹ thuật viên nhận bằng mã đúng (thành công) và mã sai (câu lỗi riêng).
- Đề xuất từ Báo động giả hiện ở hàng đợi; chuyên gia áp dụng với giá trị đã sửa; Chủ nhà yến trên trang trại có chuyên gia chỉ xem.

### 2.8 e2e (Playwright, `frontend/e2e/`)

Một spec `work-order-outcome.spec.ts`: Kỹ thuật viên báo "Thiết bị hỏng, chưa thay" kèm ảnh → Quản trị viên cấp máy → Kỹ thuật viên nhận. Cần seed một phiếu `IN_PROGRESS` có cảnh báo thiết bị và một mục kho cùng loại (hỏi Bảo thêm vào `seed:demo` nếu chưa có).

## 3. W-2, M-2: tab "Nhật ký relay" ở trang Zone (B-2)

### 3.1 API

Web `apis/farm-owner/analytics.api.ts`, mobile `services/api/analytics.api.ts`:

| Hàm | Gọi |
| --- | --- |
| `relayLog({ zoneId, from?, to?, relay?, cause?, page, limit })` | `GET /analytics/relay-log` (mới nhất trước, phân trang) |
| `relayLogHourly({ zoneId, from?, to? })` | `GET /analytics/relay-log/hourly` |

Không gửi `from`/`to` là 24 giờ qua; tối đa 7 ngày, `from` sau `to` → 400. Quyền: Chủ nhà yến, chuyên gia, Kỹ thuật viên ở nhà được giao; Quản trị viên và thợ nhà khác → 403. Trang Zone chỉ mở cho `FARM_STRUCTURE_ROLES` nên Quản trị viên không tới đây.

### 3.2 Chỗ đặt (web)

`FarmOwnerFarmZoneDetailPage.tsx` chưa có tab. Thêm `common/SectionTabs` (hoặc `StatusTabs` như các trang khác) với hai tab: "Tổng quan" (toàn bộ nội dung hiện nay, không đổi) và "Nhật ký relay". Tab chọn bằng `?tab=relay-log` để hàng đợi và thông báo mở thẳng được. Nội dung tab là `components/features/farm-owner/farms/RelayLogTab.tsx` gồm ba khối dưới đây; W-4 thêm khối thứ tư (§5.1).

### 3.3 Biểu đồ đóng cắt mỗi giờ

- Bộ chọn khoảng: 24 giờ qua (mặc định) · 3 ngày · 7 ngày.
- Một biểu đồ cột cho mỗi relay có hạn mức (Phun sương, Quạt; Loa chỉ có trong bảng). Trục ngang là giờ (`formatHourMinute`, thêm ngày khi khoảng > 24 giờ), cột xếp chồng `auto` (Tự động) · `manual` (Chỉnh tay) · `forced` (Bị ép: chế độ an toàn, khoá phun sương). Chart.js qua `lib/chartTheme.ts` (FE_Design §8; recharts chỉ dùng ở trang Thu hoạch).
- Đường ngang "Mức trung bình cho phép mỗi giờ" = `budget_per_day[relay] / 24`. Hạn mức tính trên lần tự động của cả ngày, nên vài giờ vượt đường này chưa phải vượt hạn mức; chú thích nhỏ dưới biểu đồ nói điều đó và hiện tổng lần tự động trong khoảng so với `budget_per_day × số ngày`.
- Giờ mất kết nối: tô xám các khoảng `offline` (một `to` trống là còn mất tới giờ `to` của phản hồi), chú thích "Bộ điều khiển mất kết nối, không có dữ liệu". Nhiều Bộ điều khiển trong Zone thì ghi mã thiết bị trong tooltip của dải xám.
- Không có dòng nào: `ChartEmptyFrame` với câu "Chưa có lần đóng cắt nào trong khoảng này".
- Hàm thuần `relayLogChart.ts` + test: gom `hours` thành mảng 24×n giờ đủ ô (giờ không có dòng là 0), tách theo relay, tính tổng tự động, đổi `offline` thành chỉ số cột bị tô.

### 3.4 Bảng thay đổi

- Lọc: relay (Tất cả · Phun sương · Quạt · Loa), nguyên nhân (Tất cả + 5 nguyên nhân). Khoảng thời gian dùng chung bộ chọn §3.3. Phân trang `Pagination`, 20 dòng.
- Cột: Lúc · Bộ điều khiển (`device_id`) · Relay · Bật/Tắt · Nguyên nhân · Chi tiết. Chi tiết theo nguyên nhân: Tự động → "28,4 °C · 82 % · nhu cầu 63 %" (+ "bù thời tiết +5 điểm" khi `compensation_pct` khác 0 với phun sương); Chỉnh tay → "<người chỉnh>, tới HH:mm" (`override.by_name` trống thì `_`); Chế độ an toàn → "Mẫu đo cũ hoặc lỗi cảm biến"; Khoá phun sương → "Phun sương không hiệu quả còn mở".
- Bảng trống dùng `TableEmptyState`.

### 3.5 Mobile M-2

Màn `app/zone/[zoneId].tsx`: thêm tab "Nhật ký relay" cùng ba khối. Biểu đồ bằng `react-native-gifted-charts` (cột xếp chồng, đường hạn mức `referenceLine`). Bảng rút gọn thành danh sách: dòng 1 "HH:mm · Phun sương bật", dòng 2 nguyên nhân và chi tiết; lọc relay và nguyên nhân bằng chip; tải thêm khi cuộn (`page` tăng dần).

### 3.6 Kiểm khi xong W-2/M-2

Kỹ thuật viên nhà khác mở URL Zone → trang báo không có quyền, không lộ số; khoảng 7 ngày có dải xám đúng chỗ mất kết nối; đổi bộ lọc về trang 1.

## 4. W-3, M-3: kế hoạch lắp đặt (B-3)

### 4.1 API

Web `apis/shared/installationPlans.api.ts` (mới; Chủ nhà yến và Quản trị viên cùng dùng), mobile `services/api/installationPlan.api.ts`:

| Hàm | Gọi | Ai |
| --- | --- | --- |
| `list({ houseId?, status?, page, limit })` | `GET /installation-plans` | Chủ nhà yến, Kỹ thuật viên (nhà được giao), Quản trị viên (không xem được `DRAFT`: 400) |
| `get(id)` | `GET /installation-plans/:id` | như trên |
| `create({ house_id, zones: [{ zone_id, controllers }], cameras, note?, extra_checklist? })` | `POST /installation-plans` | Chủ nhà yến. 409 khi nhà đã có một kế hoạch chưa xong |
| `update(id, { zones, cameras, note?, extra_checklist? })` | `PUT /installation-plans/:id` | Chủ nhà yến, chỉ `DRAFT` |
| `submit(id)` | `POST /installation-plans/:id/submit` | Chủ nhà yến, `DRAFT` → `SUBMITTED` |
| `cancel(id, reason)` | `POST /installation-plans/:id/cancel {reason}` | Chủ nhà yến, khi `DRAFT`, `SUBMITTED`, `ALLOCATED` |
| `returnPlan(id, reason)` | `POST /installation-plans/:id/return {reason}` | Quản trị viên, `SUBMITTED` → `DRAFT` |
| `allocate(id, items: [{ index, provisioned_device_id }])` | `POST /installation-plans/:id/allocate` (snake_case, khác B-1) | Quản trị viên |
| `receive(id, deviceId)` | `POST /installation-plans/:id/receive {deviceId}` | Chủ nhà yến, Kỹ thuật viên. 409 `DEVICE_NOT_IN_PLAN` |
| `report(id, form)` | `POST /installation-plans/:id/report`, multipart `index`, `problem` (`MISSING`/`DEFECTIVE`), `note?`, `photo` | Chủ nhà yến, Kỹ thuật viên. `DEFECTIVE` cần ảnh |

Chuyên gia → 403 ở mọi route: không hiện gì về kế hoạch cho chuyên gia.

Giới hạn form (khớp validator): mỗi Zone 0–1 Bộ điều khiển (Zone đã có Bộ điều khiển thì khoá), mỗi nhà 0–2 Camera đếm chim, ghi chú ≤ 1000 ký tự, tối đa 10 mục checklist thêm, mỗi mục ≤ 200 ký tự và không rỗng. Kế hoạch phải có ít nhất một máy (backend kiểm; client khoá nút gửi khi tổng bằng 0).

### 4.2 Chủ nhà yến: lập kế hoạch và theo dõi (web; Nhi)

Trang nhà `FarmOwnerFarmZonesPage.tsx` (route `farms/:farmId/houses/:houseId`), thẻ mới `components/features/farm-owner/installation/InstallationPlanCard.tsx` đặt trên danh sách Zone:

- Chưa có kế hoạch mở: nút "Lập kế hoạch lắp đặt" (chỉ Chủ nhà yến). Có kế hoạch `COMMISSIONED` hay `CANCELLED` gần nhất: một dòng tóm tắt và liên kết "Xem kế hoạch cũ"; vẫn lập được kế hoạch mới.
- Modal/trang form `InstallationPlanForm.tsx`: mỗi Zone của nhà một dòng với ô số Bộ điều khiển (0–4), một ô số Camera đếm chim cho nhà (0–2), ghi chú, danh sách mục checklist thêm (thêm/xoá dòng). Hai nút: "Lưu nháp" (create/update) và "Gửi Quản trị viên" (lưu rồi submit). Nhắc dưới form: các mục checklist mặc định do hệ thống thêm (Ảnh vị trí lắp, Ảnh dây và nguồn, Mọi cảm biến có số đo, Nhãn còn đọc được; camera: Ảnh vị trí, Thấy rõ lỗ ra vào, Nhãn) để người dùng không gõ trùng.
- Thẻ tiến độ khi có kế hoạch mở: trạng thái kế hoạch (badge §1.3), `return_reason` khi Quản trị viên trả về (khung cảnh báo, nút "Sửa và gửi lại"), thanh tiến độ "x/n máy đang vận hành", và bảng dòng máy: Loại · Zone · Mã đã cấp · Trạng thái dòng · Phiếu lắp đặt (trạng thái, số ảnh, liên kết mở phiếu) · Ghi chú. Dòng `INSTALLED` có `work_order.missing` thì liệt kê các điều còn thiếu (chữ backend viết sẵn cho người đọc, hiện nguyên văn). Dòng `REPLACEMENT_REQUESTED` hiện vấn đề (`problem.kind`, ghi chú, mã máy cũ).
- Nút "Huỷ kế hoạch" (lý do bắt buộc, `NoteActionModal`) khi `DRAFT`, `SUBMITTED`, `ALLOCATED`.
- Nút "Nhận máy" (Chủ nhà yến và Kỹ thuật viên của nhà) khi kế hoạch `ALLOCATED` hoặc `INSTALLING`: modal gõ mã trên nhãn. 409 `DEVICE_NOT_IN_PLAN` → "Máy này không thuộc kế hoạch lắp đặt của nhà". Nhận xong mở phiếu lắp đặt mới cho máy đó (backend làm), thẻ tải lại.
- Nút "Báo thiếu hay hỏng" ở dòng `ALLOCATED` hoặc `RECEIVED`: chọn vấn đề, ghi chú, ảnh (bắt buộc với "Hỏng khi nhận"). Dòng chuyển "Chờ máy thay".
- Hàm thuần `installationPlan.utils.ts` + test: `planProgress(plan)`, `lineActions(line, planStatus, role)` (nút nào hiện), `toPlanBody(form)`, `validatePlanForm(form)`.
- Kỹ thuật viên dùng cùng trang nhà (đã mở cho `FARM_STRUCTURE_ROLES`): thấy thẻ tiến độ, Nhận máy, Báo thiếu hay hỏng; không thấy lập, sửa, gửi, huỷ. Chuyên gia không thấy thẻ (không gọi API, tránh 403).

### 4.3 Phiếu lắp đặt (web)

Phiếu `kind = INSTALLATION` hiện trong danh sách phiếu như phiếu bảo trì: checklist (phần checklist của `WorkOrderDetailDrawer`), ảnh, nút báo xong theo checklist. Khác phiếu bảo trì:

- Khối "Thiết bị": chưa đăng ký (`node_id` trống) → nút "Đăng ký thiết bị" mở `/devices/onboarding` với nhà và Zone của dòng điền sẵn (truyền qua history state, không qua URL); báo xong bị khoá với dòng "Đăng ký thiết bị trước khi báo xong" (backend 422).
- Ít nhất một ảnh (trên phiếu hoặc mục checklist) mới báo xong được; client đếm trước như `maintenancePhoto.ts`.
- Ghi "Lỗi" một mục checklist khi máy chưa đăng ký = báo máy hỏng: phiếu sang "Chờ thiết bị thay" và dòng kế hoạch chờ máy thay. Hỏi xác nhận trước khi gửi.
- Đang "Kiểm tra" (`VERIFYING`): hiện `commission_check.missing` và giờ kiểm gần nhất `checked_at` (backend tính mỗi phút: chưa online, chưa chạy cấu hình Zone, thiếu số đo, chưa đủ 10 phút có số đo, camera chưa báo hình tốt). Hết thiếu thì phiếu sang "Chờ duyệt"; Chủ nhà yến duyệt là đưa máy vào vận hành.
- Phiếu lắp đặt không huỷ riêng được (409): ẩn nút huỷ, gợi ý báo máy hỏng hoặc huỷ kế hoạch.
- Đăng ký một máy đã cấp cho kế hoạch của nhà khác → 409 `DEVICE_RESERVED` ở `/devices/onboarding`: câu "Máy này đã được cấp cho kế hoạch lắp đặt của một nhà khác" (sửa `FarmOwnerDeviceSetupPage`, phần của Nhi).

### 4.4 Quản trị viên: cấp máy cho kế hoạch (web; Nhi)

Tab "Kế hoạch lắp đặt" trong nhóm Thiết bị (cạnh "Kho thiết bị", "Yêu cầu máy thay"), route `/system/installation-plans` (`ADMIN_ONLY`), trang `pages/admin/AdminInstallationPlansPage.tsx`, chữ qua `t()`.

- Danh sách: tab "Chờ cấp" (`SUBMITTED`, mặc định), "Đang lắp" (`ALLOCATED` + `INSTALLING`; đánh dấu kế hoạch có dòng `REPLACEMENT_REQUESTED`), "Xong" (`COMMISSIONED`, `CANCELLED`). Cột: Trang trại · Nhà · Số Bộ điều khiển · Số Camera · Gửi lúc · Trạng thái.
- Chi tiết (ngăn kéo): bảng dòng máy, ô chọn mục kho cùng loại ở mỗi dòng `PLANNED` hoặc `REPLACEMENT_REQUESTED` (`deviceStockApi.list({ kind })`, không chọn trùng một máy cho hai dòng: client chặn, backend 409). "Lưu cấp máy" gửi một lần mọi dòng đã chọn (`items` với `index` của dòng); cấp đủ thì kế hoạch sang "Đã cấp máy". Dòng thay máy hiện vấn đề và ảnh.
- "Trả về" (lý do bắt buộc) khi `SUBMITTED`.
- Không hiện số đo hay cảnh báo môi trường (FARM-FR-009); in nhãn vẫn ở trang Kho thiết bị.

### 4.5 Mobile M-3 (Len)

- Màn nhà `app/(tabs)/farms/[houseId]/index.tsx`: thẻ tiến độ kế hoạch (chỉ đọc cho lập/sửa; Chủ nhà yến lập trên web) với các dòng máy như §4.2.
- "Nhận hàng": nút mở `QrScanner`, quét liên tiếp từng nhãn, mỗi lần gọi `receive`; danh sách đã quét hiện kết quả từng máy (đã nhận, không thuộc kế hoạch, đã nhận trước đó). Ô gõ mã dự phòng.
- "Báo thiếu hay hỏng" ở một dòng: chọn vấn đề, ghi chú, chụp ảnh bằng `PhotoCaptureField`.
- Phiếu lắp đặt ở `app/work-orders/[workOrderId].tsx`: checklist (`ChecklistSection`, `ChecklistItemSheet`), ảnh, khối thiết bị với nút "Đăng ký thiết bị" mở luồng thêm thiết bị sẵn có (`AddDeviceSheet` hoặc `TechnicianAddDeviceSheet` của màn `settings.tsx`, Zone điền sẵn), danh sách điều còn thiếu khi đang kiểm tra. 409 `DEVICE_RESERVED` khi quét có câu riêng.

### 4.6 Kiểm khi xong W-3/M-3

Lập → gửi → Quản trị viên trả về → sửa, gửi lại → cấp đủ → nhận bằng mã đúng và mã lạ → báo một máy hỏng khi nhận → Quản trị viên cấp máy thay → lắp, đăng ký, báo xong → kiểm tra hết thiếu → Chủ nhà yến duyệt máy cuối → kế hoạch "Đã đưa vào vận hành".

### 4.7 e2e

`installation-plan.spec.ts`: Chủ nhà yến lập và gửi kế hoạch 1 Bộ điều khiển → Quản trị viên cấp → Chủ nhà yến nhận bằng mã. Phần lắp và kiểm tra cần thiết bị gửi heartbeat nên để kiểm tay hoặc bằng `simulator/`.

## 5. W-4, M-4: rà soát đóng cắt và đề xuất khi có cảnh báo giả (B-4)

### 5.1 Thẻ "Rà soát đóng cắt" ở tab Nhật ký relay (web: Nhi; mobile: Len)

API: `switchingReview({ zoneId, date? })` → `GET /analytics/switching-review` (thiếu `date` là hôm qua; ngày tương lai → 400; cùng quyền với nhật ký relay).

Thẻ `SwitchingReviewCard.tsx` đặt đầu tab Nhật ký relay, bộ chọn ngày (mặc định hôm qua, không chọn được hôm nay trở đi):

- Mỗi Bộ điều khiển × relay (Phun sương, Quạt) một dòng: lần tự động / hạn mức (thanh, đỏ khi `over_budget`), tổng lần đổi và chia theo nguyên nhân (`by_cause`), thời gian bật (`on_sec` → "5 giờ 12 phút"), số chu kỳ ngắn. Lần chỉnh tay và bị ép chỉ hiện, ghi rõ "không tính hạn mức".
- `needs_review = false`: một dòng xanh với `reason`. `needs_review = true` và có `proposal`: tóm tắt đề xuất (hệ số hiện tại → đề xuất, kể cả cửa sổ điều khiển `fuzzy_window_sec`), dự đoán từ `predicted` (lần đóng cắt mỗi relay hiện tại → đề xuất, chu kỳ ngắn hiện tại → đề xuất) và trạng thái đề xuất. Có `proposal` nhưng không có quyền quyết thì chỉ đọc; chuyên gia, hoặc Chủ nhà yến khi trang trại chưa có chuyên gia, có nút "Xem đề xuất" mở `/domain-expert/reviews?tab=proposals`. Không có `proposal`: hiện `reason` nguyên văn (backend viết sẵn: ít dữ liệu, R² thấp, đánh đổi quá mức, chờ rà soát 00:20).
- Thẻ không có nút sửa hệ số: hệ số chỉ sửa ở `/domain-expert/tuning` (`useOpenZoneTuning`).

### 5.2 Đề xuất hệ số từ rà soát (web: Tuấn; mobile: Len)

`CoefficientProposalCard.tsx` và `CoefficientProposalSheet.tsx`:

- Nhãn nguồn "Rà soát đóng cắt" khi `source = SWITCHING_REVIEW`; người gửi trống thì ghi "Hệ thống".
- Thêm dòng cửa sổ điều khiển khi `suggested_values.fuzzy_window_sec` có.
- Khối dự đoán thêm hai chỉ số: số lần đóng cắt mỗi ngày (Phun sương, Quạt: hiện tại → đề xuất) và số chu kỳ ngắn (hiện tại → đề xuất), cạnh tỷ lệ thời gian trong ngưỡng đang có. Khoá `predicted` thiếu thì không hiện dòng đó.
- Duyệt/từ chối: route đã bỏ `requireRole`, service cho Chủ nhà yến quyết khi trang trại chưa có chuyên gia. Bỏ điều kiện "chỉ chuyên gia" ở nút nếu có, dùng `canDecide` của `useExpertDecisionRights`.

### 5.3 Đề xuất khi cảnh báo giả lặp lại (web: Tuấn; mobile: Len)

Mục `ParameterReview` `kind = PROPOSAL`, `source = FALSE_ALERT_REVIEW`, `new_values` rỗng, `changed_by` trống. Dùng thẻ `ParameterProposalCard` của §2.5, thêm:

- Câu đầu thẻ: "Nhiều cảnh báo của nhóm này được kết luận là giả. Xem lại tham số." (chữ client).
- Danh sách bằng chứng `evidence`: lúc (`formatDateTime`), tiêu đề cảnh báo, kết luận (`false_by`, bảng §1.3; trống = cảnh báo không giả, hiện mờ để thấy tỷ lệ), số đo lúc đó nếu `reading` có (chỉ hiện các khoá đã có nhãn). Liên kết mở cảnh báo theo cách trang kiểm chứng cảnh báo đang mở.
- Ô giá trị mới trống ban đầu, điền sẵn giá trị hiện tại để sửa; "Áp dụng" khoá tới khi có một giá trị khác hiện tại.

### 5.4 Trang chỉnh tham số (web: Tuấn)

`FuzzySuggestionBox.tsx` (trên `/domain-expert/tuning`) đọc `GET /analytics/control/suggestion`, nay `predicted` có thêm các khoá đóng cắt: hiện thêm "Lần đóng cắt mỗi ngày" và "Chu kỳ ngắn" như §5.2. Không thêm thao tác mới.

### 5.5 Mobile M-4

Màn Zone tab Nhật ký relay có thẻ rà soát như §5.1 (bảng thành danh sách thẻ nhỏ mỗi relay). Màn "Việc chờ chuyên gia" hiện đề xuất hệ số nguồn rà soát và đề xuất do cảnh báo giả như §5.2, §5.3.

### 5.6 Kiểm khi xong W-4/M-4

Ngày trong hạn mức → dòng xanh; ngày vượt có đề xuất → dự đoán đóng cắt hiện đúng; Chủ nhà yến trang trại không có chuyên gia duyệt được đề xuất hệ số, trang trại có chuyên gia thì chỉ xem; đề xuất cảnh báo giả không áp dụng được khi chưa nhập giá trị.

## 6. Việc còn mở

1. **Mã máy thay trong phiếu.** `replacement` của phiếu chỉ có `provisioned_device_id` (ObjectId, không được hiện). Muốn hiện "Máy được cấp: SC-0012" ở chi tiết phiếu và trước khi quét thì backend cần thêm `replacement.device_id` vào phản hồi `GET /work-orders/:id`. Bảo thêm ở một PR nhỏ nếu W-1 cần; tới lúc đó màn chỉ ghi "Quản trị viên đã cấp máy thay".
2. **Danh sách kho chưa lọc máy rảnh.** `GET /admin/provisioned-devices` chỉ lọc theo loại; modal cấp máy (§2.4, §4.4) có thể hiện cả máy đang dùng, backend trả 409 khi chọn. Nếu khó dùng, Bảo thêm tham số `available=true`.
3. **Đường hạn mức theo giờ** (§3.3) là hạn mức ngày chia 24, chỉ để nhìn. Nếu mentor muốn biểu đồ cộng dồn trong ngày so với hạn mức ngày, đổi ở W-2 trước khi làm mobile.
4. **Ngân sách 274 lần/ngày** có thể khiến gần như ngày nào cũng vượt (todo-closed-loop-1205 §9, câu 1): thẻ rà soát vẫn hiện đúng số; đổi hằng số là việc của Report 3 §4.5.
5. **Seed cho e2e** (§2.8, §4.7): phiếu `IN_PROGRESS` có cảnh báo thiết bị, mục kho rảnh mỗi loại. Hỏi Bảo trước khi viết spec.
