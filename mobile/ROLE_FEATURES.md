# Chức năng và màn hình mobile theo 3 role

Lập ngày 05/12/2026 trên nhánh `refactor/mobile-ui-roles`, đọc từ code mobile hiện tại (cập nhật cuối ngày 05/12/2026 theo các sửa đổi: ghim nhà, Thông tin nhà, hai tab màn nhà FO, Trang chủ mới, ẩn tham số ở màn kỹ thuật viên):

- quyền: `src/utils/permission.utils.ts` (`canPerform`, `ALLOWED_ROLES`)
- tab của từng role: `src/constants/roleTabs.ts`
- màn riêng của từng role: các route trong `src/app/` chọn màn ở gốc bằng `viewExpertQueue` (Domain Expert) và `viewTechnicianWork` (Farm Technician)

**Ký hiệu**

| Ký hiệu | Nghĩa |
|---|---|
| ✅ | Được thao tác (có nút, sửa được) |
| 👁 | Chỉ xem (thấy dữ liệu hoặc khối đó nhưng không có nút thao tác) |
| — | Không có (không thấy, hoặc backend trả 403) |
| ✅\* | Farm Owner chỉ làm được khi farm **chưa có** Domain Expert (BR-22) |
| ✅\*\* | Farm Owner chỉ làm được khi farm **có** Domain Expert (BR-22) |
| ✅ᴾ | Chỉ chủ chính (người tạo farm) làm được, đồng sở hữu chỉ xem |

FO = Farm Owner · Expert = Domain Expert · Tech = Farm Technician. Tech chỉ thấy và thao tác trên **các nhà được giao**: backend trả 403 ở nhà khác.

---

## 1. Tổng hợp

| | FO | Expert | Tech |
|---|---|---|---|
| Số chức năng có (✅ hoặc 👁) | 81 | 57 | 44 |
| Được thao tác (✅) | 52 | 25 | 20 |
| Chỉ xem (👁) | 29 | 32 | 24 |
| Không có (—) | 6 | 30 | 43 |

Tổng cộng **87 chức năng** trong 12 nhóm (mục 3; 13/12/2026 thêm D8, D9, G13 và K1 cho Tech; 15/12/2026 G13 thêm cho Expert).

| Kiểu | Số chức năng |
|---|---|
| Cả 3 role đều có | 34 |
| Chỉ FO | 20 |
| Chỉ Expert | 5 |
| Chỉ Tech | 1 |
| FO + Expert (không có Tech) | 18 |
| FO + Tech (không có Expert) | 9 |
| Expert + Tech (không có FO) | 0 |

---

## 2. Màn hình: màn nào dùng chung, màn nào tách riêng

**Chung** = cùng một file màn. Sửa UI ở đó thì mọi role có màn đó đều đổi theo.
**Riêng** = route chọn component khác cho từng role. Sửa một role không ảnh hưởng role khác.

### 2.1 Thanh tab

| Tab | FO | Expert | Tech |
|---|---|---|---|
| Trang chủ | ✅ | ✅ | ✅ |
| Trang trại / Nhà yến | ✅ "Trang trại" | ✅ "Trang trại" | ✅ "Nhà yến" |
| Cảnh báo (nút tròn giữa) | ✅ | ✅ | ✅ |
| Phân tích | ✅ | ✅ | — |
| Công việc | — | — | ✅ |
| Tài khoản | ✅ | ✅ | ✅ |

Thanh tab (`components/layout/BottomTabBar.tsx`) là **chung**, chỉ khác danh sách tab.

### 2.2 Từng màn

| Màn | Route | FO | Expert | Tech | Chung / Riêng |
|---|---|---|---|---|---|
| Đăng nhập, quên / đặt lại mật khẩu | `(auth)/*` | ✅ | ✅ | ✅ | **Chung cả 3** |
| Trang chủ | `(tabs)/home` | các khối `components/home/*` (thẻ Tổng quan, lưới Việc cần làm, khung Theo dõi) | `TaskWorkbench` | `TechnicianHome` | Riêng cả 3; phần đầu chung `HomeGlowTop` (dải loang Lime + `HomeHeader`), ô việc cùng bố cục |
| Danh sách trang trại / nhà | `(tabs)/farms` · `(tabs)/farms/houses/[farmId]` | thẻ farm (màn A) → danh sách thẻ nhà `FarmHouseList` | `HouseCheckBoard` | `TechnicianHouseList` | Riêng cả 3 |
| Màn một nhà (màn B) | `(tabs)/farms/[houseId]` | màn mặc định, 2 tab Giám sát · Việc & cảnh báo (`HouseWorkPanel`) | `HouseExpertView` (Giám sát không còn danh sách thiết bị / cài đặt zone — ở Cài đặt nhà) | `HouseTechnicianView` | Riêng cả 3 |
| Cài đặt nhà | `(tabs)/farms/[houseId]/settings` | màn mặc định, 2 tab Nhà · Khu vực (⚙ trong màn nhà) | `HouseExpertSettings` | `HouseTechnicianSettings` | Riêng cả 3 |
| Thông tin nhà, khu vực | `(tabs)/farms/[houseId]/info` | ✅ (bánh răng thẻ nhà) | — | — | Chỉ FO (role khác chuyển sang Cài đặt nhà) |
| Cài đặt farm | `(tabs)/farms/farm-settings` | ✅ | — | — | Chỉ FO |
| Tạo farm | `(tabs)/farms/farm-create` | ✅ | — | — | Chỉ FO |
| Tab Cảnh báo | `(tabs)/alerts` | danh sách mặc định | `ExpertAlertsScreen` | danh sách mặc định (bảng Bộ lọc không có Trang trại) | **Chung FO + Tech**: thanh tab kéo ngang Chưa xử lý · Chờ duyệt · Đã xác nhận · Đã xử lý · Đã bác bỏ · Tất cả, dải mức, nút phễu mở bảng Bộ lọc; Expert riêng (tab kết luận gạch chân + nút phễu) |
| Chi tiết cảnh báo | `alert/[alertId]` | `AlertDetailContent` | `ExpertAlertDetailContent` | `AlertDetailContent` | **Chung FO + Tech**, Expert riêng |
| Kiểm chứng cảnh báo | `alert-verdicts` | ✅ | — (dùng tab Cảnh báo) | — | Chỉ FO |
| Phân tích | `(tabs)/analytics` | 3 nhóm gạch chân: Môi trường · Vận hành · So sánh nhà, mục con chip bo tròn | Cùng màn FO, mở ở Kiểm chứng, nút Báo cáo | — | Chung FO / Expert (09/12) |
| Phân tích một nhà | `house-analytics` | — (chuyển sang tab Phân tích) | — (chuyển sang tab Phân tích) | `TechnicianAnalyticsScreen` (13/12) | Chỉ Tech; dùng chung `useAnalyticsScope`, `AnalyticsTabs`, `AnalyticsSectionContent` với tab Phân tích |
| Thiết bị | `devices` | `DevicesScreen` | `ExpertDevicesScreen` | `TechnicianDevicesScreen` | Riêng cả 3 (13/12); dòng `DeviceRow`, `DeviceList`, `RemovedDevicesList` chung |
| Lịch sử ghi đè relay | `override-history/[zoneId]` | — (thẻ trong Phân tích) | — (thẻ trong Phân tích) | `TechnicianOverrideHistoryScreen` | Chỉ Tech |
| Công việc | `(tabs)/work` | — | — | `TechnicianWorkScreen` | Chỉ Tech |
| Phiếu công việc | `work-orders` | màn mặc định | `ExpertWorkOrdersScreen` | `TechnicianWorkScreen` | Riêng cả 3 |
| Chi tiết phiếu công việc | `work-orders/[workOrderId]` | màn mặc định | màn mặc định (chỉ đọc) | `TechnicianWorkOrderDetail` | **Chung FO + Expert**, Tech riêng |
| Bảo trì | `maintenance` | màn mặc định | `ExpertMaintenanceScreen` | `TechnicianWorkScreen` | Riêng cả 3 |
| Khuyến nghị | `recommendations` | màn mặc định | `ExpertRecommendationsScreen` | `TechnicianRecommendations` | Riêng cả 3 |
| Sức khoẻ và báo cáo | `health` | `HealthReportsPanel` | `ExpertHealthScreen` | `TechnicianHealthScreen` + `TechnicianHealthReportsPanel` | Riêng cả 3 |
| Chi tiết / chấm một ngày | `health/[dayId]` | màn mặc định | màn mặc định | `TechnicianHealthDayScreen` | **Chung FO + Expert**, Tech riêng |
| Chi tiết báo cáo sức khoẻ | `health/report/[reportId]` · `report-detail/[reportId]` | `health/report` | `report-detail` | `health/report` | **Chung FO + Tech**, Expert riêng |
| Báo cáo (tạo, nhật ký xuất) | `reports` | ✅ | ✅ | — | **Chung FO + Expert** |
| Xem trước báo cáo PDF | `report-preview/[reportId]` | ✅ | ✅ | — | **Chung FO + Expert** |
| Đánh giá ngày / Việc chờ | `pending-tasks` | màn mặc định (ngày chờ chấm; cảnh báo chờ kiểm chứng chỉ ở `alert-verdicts`) | `ExpertQueueSections` | `TechnicianPendingRatings` | Riêng cả 3 |
| Thu hoạch | `harvests` | màn mặc định | màn mặc định (chỉ đọc + kết luận mùa vụ) | `TechnicianHarvestScreen` | **Chung FO + Expert**, Tech riêng |
| Hồ sơ cấu hình | `profiles` | ✅ | ✅ | — | **Chung FO + Expert** |
| Luật khuyến nghị | `recommendation-rules` | ✅ | ✅ | — | **Chung FO + Expert** |
| Chuông thông báo | `notifications` | ✅ | ✅ (phần cảnh báo là "Chờ kiểm chứng") | ✅ | **Chung cả 3** (khác nội dung theo quyền) |
| Chi tiết thông báo | `notifications/[notificationId]` | ✅ | ✅ | ✅ | **Chung cả 3** |
| Cài đặt thông báo | `notification-settings` | ✅ | — | ✅ | **Chung FO + Tech** |
| Tài khoản | `(tabs)/profile` | trang đầy đủ | trang cơ bản | trang cơ bản | **Chung cả 3** (FO hiện thêm phần) |
| Thành viên farm | `(tabs)/profile/members`, `(tabs)/farms/farm-members` (từ khối "Chuyên gia của farm" ở Cài đặt trang trại, 10/12/2026) | ✅ | — | — | Chỉ FO |
| Đổi mật khẩu | `(tabs)/profile/change-password` | ✅ | ✅ | ✅ | **Chung cả 3** |
| Hoạt động của chuyên gia | `(tabs)/profile/expert-activity` | ✅ | ✅ (`ExpertDecisionList`, việc của chính mình) | — | Chung route, nội dung riêng |
| Chính sách quyền riêng tư | `(tabs)/profile/privacy` | ✅ | ✅ | ✅ | **Chung cả 3** |

**Thành phần dùng chung theo luật** (`mobile/CLAUDE.md`): khung điều hướng (`AppHeader`, `BottomTabBar`), dòng danh sách (`AlertRow`, `WorkOrderRow`, `RecommendationRow`…), bộ lọc (`ChoiceChips`, `OptionSheet`, `HeaderPicker`, `ScopeFilterBar`), primitive `components/ui/*`, hooks, utils, types, services.

---

## 3. Bảng chức năng

### A. Tài khoản

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| A1 | Đăng nhập, quên mật khẩu, đặt lại mật khẩu | ✅ | ✅ | ✅ | Không có đăng ký công khai; ô Email có nút ⓧ xoá nhanh |
| A2 | Đổi mật khẩu | ✅ | ✅ | ✅ | |
| A3 | Trang tài khoản cơ bản: ngôn ngữ, phiên bản, đăng xuất | ✅ | ✅ | ✅ | Ngôn ngữ lưu theo tài khoản; tài khoản chưa chọn dùng tiếng Việt |
| A4 | Trang tài khoản đầy đủ: hồ sơ, lối tắt (báo cáo, sức khoẻ…) | ✅ | — | — | `viewOwnerProfile` |
| A5 | Xem, mời, gỡ thành viên farm | ✅ᴾ | — | — | Đồng sở hữu chỉ xem |
| A9 | Giao kỹ thuật viên vào nhà, đặt thợ chính (AUTH-FR-013) | ✅ | — | — | ⚙ trên thẻ nhà › trang Thông tin nhà › "Kỹ thuật viên" (`HouseTechniciansSection`, 10/12/2026); chủ chính mời kỹ thuật viên ngay tại đó, nhận lời là được giao nhà. Như web: giao nhà không tự đặt thợ chính, có "Bỏ thợ chính", câu hỏi lại khi bỏ giao nói số ca trực sẽ bị xoá; ca trực mới mặc định là ca chính |
| A10 | Lịch trực của nhà: thêm, sửa, xoá ca (AUTH-FR-014) | ✅ | — | 👁 | Cài đặt nhà › tab Nhà › "Lịch trực" (`HouseRosterSection`, `RosterShiftSheet`); Tech chỉ xem ca của mình (L2) |
| A6 | Lịch sử quyết định của chuyên gia | 👁 / ✅\* | 👁 | — | FO: khối "Hoạt động chuyên gia" ở Trang chủ; màn đủ như web: lọc trang trại · nhà (mặc định Tất cả trang trại · Tất cả nhà), 3 tab ngắn Quyết định (nút Loại ▾, tổng số) · Tham số (thay đổi của chủ trại, `kind=CHANGE`, chỉ xem) · Đề xuất (10/12: đề xuất sửa thông số `kind=PROPOSAL` gộp gợi ý hệ số, như web; nút Trạng thái ▾ Chờ quyết định · Đã áp dụng · Đã từ chối · Tất cả). \*Đề xuất mở sheet quyết định: FO farm không có chuyên gia áp / bác ngay ở đây (BR-22), farm có chuyên gia chỉ xem; Expert xem việc của chính mình |
| A7 | Chính sách quyền riêng tư | 👁 | 👁 | 👁 | |
| A8 | Gửi, huỷ yêu cầu xoá tài khoản | ✅ | ✅ | ✅ | Report 3 AUTH-FR-012 cho **mọi người dùng**: Expert, Tech ở nhóm Bảo mật của trang Tài khoản cơ bản (`ProfileBasicContent`, 09/12/2026) |

### B. Trang trại, nhà, khu vực

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| B1 | Danh sách farm / nhà | 👁 | 👁 | 👁 | Tech: chỉ nhà được giao |
| B2 | Tạo farm | ✅ | — | — | |
| B3 | Sửa thông tin, toạ độ farm | ✅ | — | — | |
| B4 | Xoá farm | ✅ᴾ | — | — | FO (10/12): nút khoá kèm số thiết bị còn dùng, như web |
| B5 | Tạo, sửa, xoá nhà | ✅ | — | — | Tạo ở danh sách nhà (10/12, như web: số tầng để trống là 1, ô mô tả tuỳ chọn); sửa, xoá ở Thông tin nhà, nút xoá khoá khi nhà còn thiết bị |
| B6 | Tạo, đổi tên, xoá khu vực (zone) | ✅ | — | — | Ở Thông tin nhà, sửa chung form với nhà; khu vực còn bộ điều khiển thì không có nút xoá (10/12) |
| B7 | Đặt giai đoạn nhà (Đang dẫn dụ / Đã có chim) | ✅ | ✅ | 👁 | Tech: nhãn cạnh tên trang trại ở đầu màn nhà (15/12) |
| B8 | Tổng quan farm hôm nay trên thẻ nhà | 👁 | 👁 | — | |
| B9 | Tên kỹ thuật viên phụ trách nhà | 👁 | — | — | Giao người làm ở web |
| B10 | Ghim nhà lên đầu danh sách (★) | ✅ | 👁 | 👁 | Lưu ở backend theo tài khoản, chung web; nút ★ chỉ trên thẻ nhà FO, role khác thấy thứ tự theo ghim đã đặt trên web |

### C. Giám sát và điều khiển

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| C1 | Cảm biến realtime theo khu vực | 👁 | 👁 | 👁 | FO (15/12): thời tiết ngoài trời ngay trên các ô số đo, như hai role kia |
| C2 | Điều khiển tay relay (bơm, quạt…) | ✅ | 👁 | ✅ | |
| C3 | Trả relay về tự động (AUTO) | ✅ | 👁 | ✅ | |
| C4 | Lịch sử ghi đè relay, tỷ lệ thời gian tự động | 👁 | 👁 | 👁 | FO, Expert (15/12): thẻ ở Phân tích ghi thêm vai trò người điều khiển và giờ dự kiến kết thúc của lệnh đang chạy |
| C5 | Nhật ký relay và thẻ rà soát đóng cắt (ENV-FR-031, ANALYTICS-FR-018, 019) | 👁 | 👁 | 👁 | Trang `relay-log/[zoneId]`, mở từ Phân tích › Điều khiển và phần relay của màn nhà (Tech: tab Thiết bị); "Xem đề xuất hệ số": Expert vào Việc chờ, FO vào Hoạt động chuyên gia, Tech không có nút |
| C5 | Camera trực tiếp, số chim hôm nay | 👁 | 👁 | 👁 | |
| C6 | Vẽ vòng đếm chim của camera | ✅\* | ✅ | — | Farm có Expert: FO chỉ xem vòng và lịch sử, các nút khoá kèm ghi chú (BR-22, Report 3 4.7.0). Expert mở ở chế độ xem, bấm "Sửa vòng đếm" mới chỉnh. Tech không thấy nút |

### D. Thiết bị

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| D1 | Danh sách thiết bị, trạng thái, đồng bộ cấu hình | 👁 | 👁 | 👁 | Expert: ở Cài đặt nhà, chạm mở chi tiết chẩn đoán (chỉ xem), có ngày kích hoạt (15/12) |
| D2 | Thiết lập controller bằng QR, dời tầng, thay, gỡ, khôi phục | ✅ | — | ✅ | SF-01, G-34; Expert chỉ thấy danh sách (D1). FO (10/12, như web): khối "Đã gỡ trong 24 giờ" (`removed=recent`) với hạn còn lại và nút khôi phục; dời chọn Trang trại › Nhà › Zone, Zone đã có bộ điều khiển ghi rõ và không chọn được; mã thiết bị kiểm `[A-Za-z0-9_-]` tối đa 40, mã kích hoạt 128, lý do 500; sheet chi tiết có bộ phận của controller và cảnh báo, phiếu đang mở của thiết bị. Tech (13/12): khối "Đã gỡ trong 24 giờ" như FO, sheet chi tiết cũng có bộ phận, cảnh báo và phiếu đang mở. FO, Tech (15/12): đăng ký lỗi thì nói đúng lý do theo mã lỗi (đã thu hồi, thuộc farm khác, đã cấp cho nhà khác, Zone đã có bộ điều khiển…) |
| D3 | Đăng ký, gỡ camera AI; nhập địa chỉ camera IP | ✅ | — | ✅ | Expert chỉ thấy danh sách (D1). FO, Tech (15/12, như web): đăng ký camera xong nhập luôn địa chỉ camera IP, rồi chờ bước "Camera IP có hình" |
| D4 | Khởi động lại controller | ✅ | — | ✅ | FO (10/12), Tech (13/12): khoá kèm lý do khi firmware cũ hơn 1.4.0 hoặc mất kết nối, như web |
| D5 | Cài lại Wi-Fi cho controller | ✅ | — | ✅ | Tech (10/12): gửi Wi-Fi mới từ xa khi controller trực tuyến, firmware ≥ 2.4.4 (`TechnicianWifiSection`); còn lại hướng dẫn cài tại chỗ. FO (10/12) như vậy trong sheet thiết bị của mình (`DeviceWifiSection`) |
| D7 | Gửi lại bản firmware cập nhật không thành công | ✅ | — | ✅ | Tech (10/12): lý do lỗi và nút "Cập nhật lại" trong chi tiết controller (`TechnicianOtaFailureNotice`, FARM-FR-013); FO (10/12) như vậy trong sheet thiết bị của mình (`OtaFailureNotice`), như web |
| D6 | Loa ru: lịch, âm lượng, bài | ✅ | 👁 | 👁 | Expert: `ExpertLullabySection` (05/12) |
| D8 | Màn Thiết bị: mọi thiết bị, tab Cần xử lý, câu việc cần làm (FARM-FR-005, 006, 015; G-36 M-1) | 👁 | 👁 | 👁 | Trang `devices` (13/12, như `/devices` của web): lọc Trang trại › Nhà › Zone, tab Tất cả · Cần xử lý · Online · Chờ; mở từ dòng thiết bị ở Trang chủ, nút "Thiết bị" ở tab Trang trại / Nhà yến và thông báo thao tác trên thiết bị; Tech mở thẳng tab Cần xử lý khi có. Thêm, dời, gỡ vẫn ở Cài đặt nhà (D2); Tech có nút "Thêm thiết bị" và nút trong sheet thiết bị mở thẳng Cài đặt của nhà đó (15/12). FO (15/12): nút "Thêm thiết bị" và nút dời, thay, gỡ trong bảng chi tiết mở thẳng Cài đặt của nhà, ‹ quay lại trang này |
| D9 | In nhãn mã QR tầng (FARM-FR-011) | ✅ | — | — | Cài đặt nhà › tab Khu vực › "Mã QR tầng" (13/12, như web): nhãn 60 × 32 mm qua hộp in của máy, có Lưu PDF |

### E. Tham số và cấu hình

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| E1 | Ngưỡng môi trường của khu vực | ✅\* | ✅ | 👁 | Farm có Expert: FO chỉ xem, chân mục ghi "Chuyên gia của farm chỉnh mục này" (G-42, 10/12) |
| E2 | Hệ số fuzzy | ✅\* | ✅ | — | như trên; ẩn ở màn kỹ thuật viên (05/12). Expert (15/12, như web): giá trị mặc định cạnh từng hệ số và gợi ý hệ số, áp dụng ngay trong mục |
| E3 | Tham số phát hiện của khu vực | ✅\* | ✅ | — | như trên; ẩn ở màn kỹ thuật viên (05/12). Expert thấy giá trị mặc định (15/12) |
| E4 | Mức giảm tỷ lệ chim về tổ của nhà | ✅\* | ✅ | — | như trên; ẩn ở màn kỹ thuật viên (05/12). Expert thấy giá trị mặc định (15/12) |
| E5 | Lịch đếm chim | ✅\* | ✅ | — | như trên; ẩn ở màn kỹ thuật viên (05/12) |
| E6 | Mức chỉ số sức khoẻ của nhà | ✅\* | ✅ | — | |
| E7 | Luật bù thời tiết cho phun sương | ✅\* | ✅ | — | Ẩn ở màn kỹ thuật viên (05/12). Expert thấy thời tiết ngoài trời lúc này trên danh sách luật và ở màn nhà (15/12) |
| E8 | Gửi đề xuất luật thời tiết cho chuyên gia | — | — | — | Bỏ từ 10/12 (G-42): backend đã gỡ route, farm có Expert thì FO chỉ xem |
| E9 | Duyệt, từ chối đề xuất luật thời tiết | — | ✅ | — | Chỉ còn các đề xuất gửi trước G-42 |
| E10 | Xem và áp gợi ý hệ số | ✅\* | ✅ | — | |
| E11 | Hồ sơ cấu hình: xem, soạn bản nháp | ✅\* (xem: ✅) | ✅ | — | |
| E12 | Hồ sơ cấu hình: duyệt, lưu trữ | — | ✅ | — | |
| E13 | Hồ sơ cấu hình: áp cho các nhà | ✅ | — | — | |
| E14 | Luật khuyến nghị: xem, viết, sửa | ✅\* (xem: ✅) | ✅ | — | |
| E15 | Luật khuyến nghị: bật, tắt | ✅\* | ✅ | — | Farm có Expert: luật của FO tắt, chờ Expert bật |

### F. Cảnh báo và thông báo

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| F1 | Danh sách cảnh báo | 👁 | 👁 | 👁 | Expert: tab Tất cả có mọi cảnh báo của phạm vi, kể cả cảnh báo thiết bị (user 03/12/2026); tab Chờ duyệt và lọc Kết luận chỉ cảnh báo suy luận |
| F2 | Chi tiết cảnh báo | 👁 | 👁 | 👁 | "Sắp vượt ngưỡng" còn mở: FO, Tech thấy biểu đồ dự báo mới nhất (`AlertForecastCard`, 15/12, như web) |
| F3 | Xác nhận đã biết, ghi nguyên nhân tại chỗ | ✅ | 👁 | ✅ | |
| F4 | Bằng chứng của cảnh báo suy luận | 👁 | 👁 | — | Backend chưa mở cho Tech |
| F5 | Phán quyết cảnh báo suy luận (xác nhận / bác bỏ) | ✅\* | ✅ | — | |
| F6 | Thống kê kiểm chứng cảnh báo | 👁 | 👁 | — | FO: màn `alert-verdicts` (nơi duy nhất), ô Trang chủ đếm mọi farm, tách "Bạn kết luận" / "Chuyên gia kết luận"; Expert: tab Cảnh báo + Phân tích |
| F7 | Nhắc chuyên gia (cảnh báo, báo cáo, mùa vụ) | ✅\*\* | — | — | |
| F8 | Trả lời yêu cầu kiểm tra tại chỗ | 👁 | 👁 | ✅ | |
| F9 | Chuông thông báo: đọc, xoá | ✅ | ✅ | ✅ | |
| F10 | Cài đặt thông báo: Push, Telegram, kênh theo mức | ✅ | — | ✅ | Expert không nhận push / Telegram |
| F11 | Giờ yên lặng | ✅ | — | — | |
| F12 | Việc của một nhà ngay trong màn nhà | 👁 | 👁 | 👁 | FO: tab Việc & cảnh báo — cảnh báo, chờ kiểm chứng, khuyến nghị, phiếu (+ tạo phiếu), bảo trì, ngày chờ chấm, lần thu nháp; Expert: tab Cảnh báo & việc chờ; Tech: tab Việc. Cuối tab của FO có dòng sản lượng tháng của nhà (15/12) |

### G. Phiếu công việc và bảo trì

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| G1 | Xem phiếu công việc | 👁 | 👁 | 👁 | Tech: Trang chủ đếm phiếu giao cho mình. Expert (15/12, như web): lọc Trang trại › Nhà và theo từng trạng thái |
| G2 | Tạo phiếu công việc | ✅ | — | — | |
| G3 | Bắt đầu, báo xong phiếu (nguyên nhân, ghi chú, ≤ 5 ảnh), checklist | ✅ | — | ✅ | Ảnh chụp tại chỗ hoặc chọn từ thư viện (FO 10/12, Tech 13/12) |
| G4 | Duyệt, mở lại, huỷ, giao lại phiếu | ✅ | — | — | |
| G5 | Xem kế hoạch bảo trì, đến hạn, lịch sử ghi | 👁 | 👁 | 👁 | Tech: thêm mục "Kế hoạch đã xoá" thu gọn cuối danh sách (15/12, như tab của web). Expert (15/12): lọc Trang trại › Nhà, bốn tab Cần bảo trì · Đã lên lịch · Tất cả kế hoạch · Đã xoá |
| G6 | Tạo, sửa, xoá kế hoạch bảo trì | ✅ | — | — | |
| G7 | Góp ý kế hoạch bảo trì | — | ✅ | — | |
| G8 | Kế hoạch lắp đặt: lập, sửa, gửi, huỷ (MF-09, FARM-FR-016, 017, 021) | ✅ | — | — | Trang `installation/[houseId]`; form chọn hoặc bỏ từng mục kiểm có sẵn theo loại máy (15/12, như web) |
| G9 | Nhận máy (quét nhãn hoặc nút "Đã nhận" của từng máy), báo máy thiếu / hỏng (FARM-FR-018, 019) | ✅ | — | ✅ | Tech: `TechnicianInstallationScreen` (09/12/2026), mở từ dòng Lắp đặt ở tab Việc của màn nhà; chỉ thấy kế hoạch đã gửi, hết kế hoạch đang chạy thì xem lại kế hoạch đã đóng gần nhất (15/12) |
| G10 | Phiếu lắp đặt: thiết lập thiết bị, checklist, kiểm tra đưa vào vận hành | ✅ | — | ✅ | Tech: `TechnicianInstallationDeviceCard`; "Thiết lập thiết bị" mở cài đặt nhà với `?setup=controller\|camera` |
| G11 | Chờ thiết bị thay: nhận máy thay bằng quét nhãn (OPS-FR-011) | ✅ | — | ✅ | Tech: `TechnicianReplacementCard`, bộ lọc "Chờ thiết bị thay" ở danh sách phiếu |
| G12 | Kết cục phiếu báo động giả, xem đề xuất sửa thông số | 👁 | 👁 | 👁 | Tech: `TechnicianWorkOrderOutcomeCard` chỉ xem, không có nút "Mở đề xuất" |
| G13 | MTTA, MTTR, tỷ lệ bảo trì đúng hạn (OPS-FR-009) | 👁 | 👁 | — | Thẻ "Xử lý sự cố" đầu màn Phiếu công việc của FO (13/12, như web): 30 ngày gần nhất, theo farm và nhà đang lọc; màn phiếu của Expert có cùng thẻ (15/12) |

### H. Khuyến nghị

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| H1 | Xem khuyến nghị | 👁 | 👁 | 👁 | Tech: nhà được giao; FO: chạm ở tab Việc & cảnh báo của nhà mở thẳng khuyến nghị; Expert: lọc Trang trại › Nhà (15/12) |
| H2 | Chấp nhận, từ chối khuyến nghị | ✅ | — | — | |

### I. Sức khoẻ và báo cáo

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| I1 | Trạng thái ngày của nhà | 👁 | 👁 | 👁 | |
| I2 | Chấm, bỏ qua, ghi chú một ngày | ✅ | — | ✅ | BR-31 |
| I3 | Danh sách ngày chờ chấm ("Đánh giá ngày") | ✅ | — | ✅ | FO: ô "Ngày chờ đánh giá" ở Trang chủ |
| I4 | Ngày đánh giá khác hệ thống | 👁 | 👁 | — | |
| I5 | Độ khớp của hệ thống với người chấm | 👁 | 👁 | — | |
| I6 | Xem báo cáo sức khoẻ ngày / tuần / tháng | 👁 | 👁 | 👁 | |
| I7 | Tạo báo cáo, xuất PDF / CSV | ✅ | ✅ | ✅ | Tech: nhà được giao; CSV của 7 / 14 / 30 ngày đang xem ngay ở danh sách Các ngày (15/12; FO xuất được cả "Tất cả nhà") |
| I8 | Viết kết luận báo cáo | — | ✅ | — | |

### J. Thu hoạch

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| J1 | Xem các lần thu hoạch | 👁 | 👁 | 👁 | FO, Expert (15/12, như web): "Tất cả nhà" của một trang trại, người ghi, môi trường 7 ngày và đàn chim 30 ngày trước thu, chia sẻ CSV. Tech: màn riêng không có ba phần này |
| J2 | Ghi lần thu | ✅ | — | ✅ | FO: xác nhận ngay; Tech: bản nháp chờ FO xác nhận |
| J3 | Sửa, xoá lần thu | ✅ | — | ✅ | Tech: chỉ bản nháp do chính mình ghi |
| J4 | Xác nhận lần thu nháp của kỹ thuật viên | ✅ | — | — | Ô "Lần thu chờ xác nhận" ở Trang chủ, mở màn Thu hoạch của nhà |
| J5 | Kết luận mùa vụ | 👁 | ✅ | — | |

### K. Phân tích

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| K1 | Tab Phân tích: Môi trường, Thiết bị, So sánh nhà | 👁 | 👁 | 👁 | Expert mở mặc định ở Kiểm chứng. Tech (13/12): trang `house-analytics` của một nhà được giao, mở từ màn nhà, không có tab, không có So sánh nhà, Kiểm chứng, gợi ý hệ số; có thời tiết hiện tại. Cả 3 (15/12): biểu đồ NH3, CO2 theo thời gian và số cao nhất trong kỳ |
| K2 | Đàn chim: xu hướng, phiên sáng / tối | 👁 | 👁 | 👁 | Tech: xu hướng 7 ngày trong tab Lịch sử của màn nhà; theo tuần, tháng ở trang Phân tích của nhà (13/12). Cả 3 (15/12): thẻ "Quy mô đàn theo thời gian" theo tuần, tháng trong 90 ngày (`FlockTrendCard`) |
| K3 | Xem lại video phiên đếm (VISION-FR-021) | 👁 | 👁 | 👁 | Trang `camera-replay`, mở từ màn nhà (Tech: dưới dải số chim ở tab Thiết bị) và nút "Xem lại video" trong bằng chứng cảnh báo (Tech không có bằng chứng, backend chỉ mở cho FO, Expert) |

### L. Việc chờ và ca trực

| # | Chức năng | FO | Expert | Tech | Ghi chú |
|---|---|---|---|---|---|
| L1 | Hàng việc chờ chuyên gia: giữ / hoàn thay đổi của FO, duyệt gợi ý | — | ✅ | — | |
| L4 | Áp / bác đề xuất sửa thông số từ hiện trường (OPS-FR-010, EXPERT-FR-023) | ✅\* | ✅ | — | `ParameterProposalSheet`: số đề xuất sửa được, bác cần lý do; mở từ Việc chờ, Duyệt nhanh, thông báo và thẻ Kết cục của phiếu báo động giả. FO trên farm có chuyên gia chỉ đọc |
| L2 | Ca trực hôm nay | — | — | 👁 | |
| L3 | Số việc đang chờ trên chip farm / nhà và chuông | 👁 | 👁 | 👁 | Mỗi role đếm việc của chính mình |
