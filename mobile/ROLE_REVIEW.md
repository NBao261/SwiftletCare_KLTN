# Rà nghiệp vụ 3 role mobile theo chuẩn thị trường

Lập ngày 05/12/2026, đi kèm `ROLE_FEATURES.md`. `ROLE_FEATURES.md` liệt kê **đúng theo code hiện có**. File này đối chiếu code đó với:

1. **Report 3 §2.4** (bảng quyền chuẩn của dự án). Đây là nguồn cao nhất: đổi quyền khác Report 3 là đổi yêu cầu, phải qua BA, không sửa trong code.
2. **Cách các hệ thống ngoài thị trường chia role** (nguồn ở cuối file), để chọn trong phạm vi quyền Report 3 cho phép: màn nào nên hiện, màn nào chỉ để xem, màn nào nên ẩn cho gọn.

FO = Farm Owner · Expert = Domain Expert · Tech = Farm Technician.

---

## 1. Chuẩn thị trường: mỗi role tương ứng với gì

| Role SwiftletCare | Role tương ứng ngoài thị trường | Cách thị trường làm |
|---|---|---|
| **FO** (chủ trại) | Owner / Manager (Farmable), Administrator (MaintainX) | Toàn quyền: thêm, sửa, xoá mọi dữ liệu; quản lý thành viên; xem báo cáo. Farmable chỉ cho Owner, Manager thêm, sửa, xoá cánh đồng (tương đương nhà, khu vực). |
| **Expert** (chuyên gia) | Advisor (Farmable, Phase, GeoPard), agronomist (FarmQA) | Xem toàn bộ dữ liệu farm, chỉ đọc phần vận hành; đưa khuyến nghị; tải báo cáo; toàn quyền ở vài mảng chuyên môn (FarmQA: kế hoạch, đơn thuốc). Không sửa cấu trúc farm, không làm việc vận hành. |
| **Tech** (kỹ thuật viên) | Crew (Farmable), Full User / Operator (MaintainX), technician app (Click Maint, Oracle Mobile Technician) | App mở thẳng vào **việc được giao** ("My Work Orders", "My Tasks"); chỉ thấy việc của mình; cài đặt chỉ có hồ sơ và mật khẩu; **không có mục báo cáo** (MaintainX chỉ cho Administrator xem báo cáo). |
| Admin | Administrator console | Làm trên web, không vào app mobile. Facilio thậm chí tách hẳn app theo role. |

Các app nhà yến ngoài thị trường hiện chủ yếu là bản thử nghiệm của trường, đều chỉ có **một role**: giám sát realtime, cảnh báo ngưỡng, điều khiển thiết bị, lịch sử, thu hoạch, báo cáo. Vì vậy chuẩn chia role phải lấy từ app quản lý nông trại (Farmable, Phase) và app bảo trì (CMMS).

**Kết luận:** SwiftletCare chia role **đúng hướng thị trường**. FO là Owner, Expert là Advisor có thêm quyền duyệt tham số, Tech là Crew có màn riêng mở vào việc được giao và không có tab Phân tích (Phân tích của nhà được giao là trang mở từ màn nhà, user 13/12/2026).

---

## 2. Bảng CRUD chuẩn theo Report 3 §2.4

C = tạo · R = xem · U = sửa / thao tác · D = xoá · ✔ = duyệt / quyết định · — = không có.
Cột cuối so với code hiện tại.

| Đối tượng | FO | Expert | Tech (nhà được giao) | Code |
|---|---|---|---|---|
| Farm | C R U, D (chủ chính) | R | R | Khớp |
| Nhà yến | C R U D | R, U giai đoạn nhà | R | Khớp |
| Khu vực (zone) | C R U D | R | R | Khớp |
| Thành viên farm | C (mời) R D (chủ chính) | — | — | Khớp; giao kỹ thuật viên vào nhà và thợ chính ở trang Thông tin nhà (⚙ trên thẻ nhà), lịch trực ở Cài đặt nhà, tab Nhà, từ 10/12/2026 (trước đó chỉ trên web) |
| Controller (QR, dời, thay, gỡ, restart) | C R U D | R | C R U D | Khớp |
| Camera AI, địa chỉ camera IP | C R U D | R | C R U D | Khớp |
| Vòng đếm chim | C R U D khi farm chưa có expert; có expert: R | C R U D | — | Khớp (09/12, Report 3 4.7.0) |
| Lệnh tay relay | U | R | U | Khớp |
| **Lịch loa ru** | R U | **R** | R | ✔ Đã khớp (05/12): `viewLullaby` có `DOMAIN_EXPERT` |
| Ngưỡng, hệ số fuzzy, tham số phát hiện, lịch đếm | R U (expert duyệt sau) | R U ✔ | R | Khớp |
| Mức chỉ số sức khoẻ | R U (expert duyệt sau) | R U ✔ | — | Khớp |
| Luật bù thời tiết | R, đề xuất (U khi farm chưa có expert) | R U ✔ | R | Khớp |
| Hồ sơ cấu hình | C R U bản nháp, áp cho nhà | C R U ✔ lưu trữ | — | ✔ Khớp (06/12): chuyên gia nhiều farm duyệt, lưu trữ được cả hồ sơ của farm khác (trước đó sheet không có Duyệt) |
| Luật khuyến nghị | C R U (bật khi farm chưa có expert) | C R U ✔ bật | — | ✔ Khớp (06/12): FO trên farm có expert chỉ mở luật còn chờ bật (luật đang chạy chỉ xem, EXPERT-FR-016); chuyên gia mở luật từ thông báo về đúng farm |
| Khuyến nghị | R ✔ chấp nhận / từ chối | R | R | Khớp |
| Cảnh báo | R, U xác nhận | R, ✔ phán quyết cảnh báo suy luận | R, U xác nhận, trả lời kiểm tra tại chỗ | Khớp |
| Phiếu công việc | C R U (làm) ✔ duyệt, mở lại, huỷ, giao lại | R | R U (bắt đầu, báo xong) | Khớp |
| Kế hoạch bảo trì | C R U D | R, góp ý | R | ✔ Khớp (06/12): thêm nút "Góp ý" ở màn bảo trì của chuyên gia (trước đó chỉ đọc) |
| Ngày sức khoẻ | R U (chấm) | R, xem ngày lệch | R U (chấm) | ✔ Khớp (06/12): bỏ lọc "Cần đánh giá" của chuyên gia; dòng ngày lệch có bốn chỉ số và mở chi tiết ngày (EXPERT-FR-022) |
| Báo cáo sức khoẻ | R, tải, nhắc expert | R, tải, ✔ kết luận | R, tải | ✔ Khớp (06/12): chi tiết báo cáo của FO và Tech có Chia sẻ CSV · Xem trước PDF (trước đó ghi "tải trên bản web") |
| Thu hoạch | C R U D ✔ xác nhận | R, ✔ kết luận mùa vụ | C, U D bản nháp của mình | Khớp |
| Cài đặt thông báo | R U, giờ yên lặng | — | R U | Khớp |
| Yêu cầu xoá tài khoản (AUTH-FR-012, "All users") | C, huỷ | C, huỷ | C, huỷ | ✔ Khớp (09/12): trang Tài khoản cơ bản của Expert, Tech có Gửi / Huỷ yêu cầu ở nhóm Bảo mật |

**Code khớp Report 3 ở 23/23 dòng** (rà 06/12/2026, dòng cuối khớp từ 09/12/2026). Dòng lịch loa ru đã khớp từ 05/12; "Yêu cầu xoá tài khoản" của Expert, Tech đã thêm ngày 09/12.

Rà lại ngày 06/12/2026: 5 dòng ghi "Khớp" (hồ sơ cấu hình, luật khuyến nghị, kế hoạch bảo trì, ngày sức khoẻ, báo cáo sức khoẻ) thật ra còn thiếu trên mobile; đã bổ sung cùng ngày, ghi ở cột cuối từng dòng.

---

## 3. Màn / khối nên ẩn hoặc gọn lại theo role

"Read" trong Report 3 nghĩa là **được phép xem, không bắt buộc phải hiện**. Vì vậy ẩn một khối chỉ-xem không trái Report 3, miễn là không có FR nào bắt role đó phải thấy. Chỗ nào ẩn sẽ đụng một quyền Report 3 ghi rõ thì mình ghi "hỏi BA".

### 3.1 Farm Technician: đã gọn (T1–T3 làm ngày 05/12/2026, T4 giữ nguyên)

| # | Màn / khối | Hiện tại | Đề xuất | Lý do |
|---|---|---|---|---|
| T1 | Cài đặt nhà: hệ số fuzzy, tham số phát hiện, mức giảm tỷ lệ về tổ | ✔ **Đã ẩn** | **Ẩn** | Thông số kỹ thuật cho chuyên gia chỉnh, thợ không dùng tại chỗ. Thị trường: Crew / technician không thấy cấu hình. |
| T2 | Cài đặt nhà: luật bù thời tiết, lịch đếm chim | ✔ **Đã ẩn** | **Ẩn** | Như trên, thợ không ra quyết định dựa trên các mục này. |
| T3 | Cài đặt nhà: ngưỡng môi trường | ✔ **Đã gọn**: thẻ "Ngưỡng môi trường" (Thấp · Cao), bỏ dòng mô tả và nhãn nhóm "Tham số (chỉ xem)" | **Giữ, gọn lại** | Thợ cần biết mức đúng để kiểm tra khi xử lý cảnh báo. |
| T4 | Báo cáo sức khoẻ tuần / tháng, xuất PDF / CSV | 👁 + ✅ tải (06/12: thêm Chia sẻ CSV · Xem trước PDF ở chi tiết báo cáo — trước đó Tech chưa tải được; Trang chủ không có lối tắt báo cáo) | **Hỏi BA:** giữ trong màn Sức khoẻ, không đưa lối tắt ra Trang chủ | Thị trường: CMMS chỉ cho admin xem báo cáo. Nhưng Report 3 ghi rõ Tech được tải báo cáo nhà được giao, nên không tự ẩn. |

Giữ nguyên: Trang chủ = việc của tôi; tab Công việc; tab Nhà yến chỉ nhà được giao; Phân tích của nhà được giao là trang `house-analytics` mở từ màn nhà, không thêm tab, không có So sánh nhà và gợi ý hệ số (user 13/12/2026, như web); lịch loa ru chỉ xem (cần khi kiểm tra loa tại chỗ); giai đoạn nhà dạng nhãn ở đầu màn nhà (có trong code từ 15/12/2026); thời tiết ngoài trời cạnh số đo của khu vực (15/12/2026, như web); khuyến nghị của nhà chỉ xem ở tab Lịch sử. Không có Phân tích là đúng chuẩn thị trường.

### 3.2 Domain Expert: ẩn các nút vận hành và khối thiết lập thiết bị

| # | Màn / khối | Hiện tại | Đề xuất | Lý do |
|---|---|---|---|---|
| X1 | Cài đặt nhà: thêm controller bằng QR, dời / thay / gỡ, đăng ký camera, nhập địa chỉ camera IP | ✔ **Đã đúng** (05/12): chỉ có danh sách camera, controller kèm trạng thái; không có nút thêm, menu dời / thay / gỡ, ô QR (`setupDevice`, `registerCamera` không có Expert) | **Ẩn hẳn khối thiết lập**, chỉ giữ danh sách thiết bị + trạng thái | Report 3: Expert "–" với đăng ký thiết bị và địa chỉ camera, chỉ "read" danh sách thiết bị. Thị trường: Advisor không sửa cấu trúc. |
| X2 | Relay trong màn nhà | ✔ **Đã đúng**: hàng relay chỉ hiện chữ BẬT / TẮT (kèm %), dòng "Điều khiển tay · tự động lại lúc …" khi đang tay, "AUTO" ở bộ điều khiển; không có công tắc, không mở sheet, không có "Về AUTO" (`controlRelay` không có Expert) | **Chỉ hiện trạng thái** Bật / Tắt / Tay / Tự động; không hiện hàng nút hay sheet điều khiển bị khoá | Report 3: Expert "–" lệnh tay. Nút khoá làm người dùng tưởng là lỗi. |
| X3 | Xác nhận cảnh báo | ✔ **Đã đúng**: mục "Xác nhận" ghi "{tên} xác nhận lúc {giờ}" và ghi chú; không có nút (`acknowledgeAlert` không có Expert) | **Chỉ hiện** "Đã xác nhận bởi … lúc …"; không hiện nút | Report 3: Expert "–" xác nhận. |
| X4 | Chi tiết phiếu công việc (màn chung với FO) | ✔ **Đã kiểm** (05/12): Expert là người đọc, không có thanh đáy, menu ⋮ hay sửa checklist; đã ẩn thêm câu "Kiểm tại nhà yến rồi duyệt, hoặc huỷ phiếu…" (chỉ chủ trại thấy) | **Giữ**, kiểm lại để không có thanh hành động nào hiện cho Expert | Report 3: Expert "read". |
| X5 | Thu hoạch | ✔ **Đã đúng**: không có nút "Ghi lần thu", chạm lần thu chỉ mở xem (`recordHarvest`, `canEditHarvestRun`) | **Giữ** (cần để viết kết luận mùa vụ), không hiện nút ghi lần thu | Report 3: Expert "read" + kết luận mùa vụ. |
| X6 | Lịch loa ru | ✔ **Đã thêm** (05/12): mục "Loa ru" chỉ xem trong tab Theo khu vực của cài đặt nhà, mỗi bộ điều khiển một mục (`ExpertLullabySection`, `viewLullaby` thêm Expert) | **Thêm** khối chỉ xem | Report 3: Expert "read" (dòng lệch ở mục 2). |

Đối chiếu với web (15/12/2026): phiếu công việc, bảo trì, khuyến nghị lọc theo Trang trại › Nhà (`useFarmHouseFilter`); màn phiếu có thẻ Xử lý sự cố; mục hệ số có giá trị mặc định và gợi ý hệ số; thời tiết ngoài trời ở màn nhà và luật bù thời tiết; chia sẻ CSV các ngày sức khoẻ. Chưa ghim nhà trên mobile (thứ tự theo nhà đã ghim trên web).

Giữ nguyên: Trang chủ = hàng việc chờ chuyên gia; tab Cảnh báo = kiểm chứng cảnh báo suy luận; Phân tích mở ở Kiểm chứng; không có cài đặt thông báo (Expert không nhận push, Telegram).

### 3.3 Farm Owner: không cần ẩn màn nào

FO tương ứng Owner / Manager của thị trường, nên thấy mọi màn. Chỉ có một quy tắc theo trạng thái farm, code **đã làm đúng**:

| Farm | Nút FO thấy | Nút FO không thấy |
|---|---|---|
| Chưa có Expert | Phán quyết cảnh báo suy luận, áp gợi ý hệ số, bật / tắt luật khuyến nghị, sửa luật thời tiết, ngưỡng, hệ số, tham số phát hiện, lịch đếm, mức chỉ số, hồ sơ, luật khuyến nghị | Nhắc chuyên gia |
| Có Expert | Nhắc chuyên gia; các mục tham số chỉ xem, ghi "Chuyên gia của farm chỉnh mục này" (G-42, 10/12/2026) | Phán quyết, áp gợi ý, sửa mọi tham số, luật, hồ sơ |

Một gợi ý UX nhỏ, không phải ẩn: trên farm có Expert, các khối FO chỉ được xem (kết quả kiểm tra tại chỗ, kết luận báo cáo, kết luận mùa vụ) nên hiện dạng nhãn trạng thái, không vẽ thành khung nhập bị khoá.

✔ **Đã kiểm lại code (05/12/2026), không phải sửa:**

| Nút / khối | Chỗ kiểm (`canPerform` + `farmHasExpert`) | Kết quả |
|---|---|---|
| Phán quyết cảnh báo suy luận | `alert/AlertDetailContent` (`setAlertVerdict`) | Chỉ hiện khi farm chưa có Expert |
| Áp gợi ý hệ số | `analytics/SuggestionCard` (`applyCoefficientSuggestion`) | Chỉ hiện khi farm chưa có Expert; có Expert thì ghi trạng thái chờ |
| Bật / tắt luật khuyến nghị | `app/recommendation-rules` (`activateRecommendationRule`) | Có Expert: luật FO lưu xong ở trạng thái tắt, dòng ghi "Chờ chuyên gia bật" |
| Sửa luật thời tiết và các mục tham số | `farm/settings/*Section`, `useParameterEditAccess` (`FARM_OWNER_WITHOUT_EXPERT`) | Sửa khi chưa có Expert, chỉ xem khi có (G-42: route gửi đề xuất đã bỏ) |
| Nhắc chuyên gia | chi tiết cảnh báo, báo cáo, chu kỳ thu hoạch (`remindExpert`) | Chỉ hiện khi farm có Expert |
| Kết quả kiểm tra tại chỗ, kết luận báo cáo, kết luận mùa vụ | `alert/OnsiteCheckCard`, `analytics/HouseReportDetail`, `harvest/HarvestCycleCard` | Đã là chữ / nhãn trạng thái, không có ô nhập bị khoá |

Khi chưa biết farm có Expert hay không (đang tải), mọi nút của hai nhóm trên đều ẩn (`farmHasExpert === false` / `=== true`).

✔ **So với web (15/12/2026):** đã thêm các chỗ FO còn thiếu: mục kiểm có sẵn và nút "Đã nhận" ở kế hoạch lắp đặt, địa chỉ camera và bước chờ hình ngay khi thêm camera, lý do đăng ký thiết bị lỗi, lối sang Cài đặt từ trang Thiết bị, CSV các ngày sức khoẻ và thu hoạch, thu hoạch "Tất cả nhà" kèm số liệu trước thu, biểu đồ NH3, CO2 và quy mô đàn, thời tiết và sản lượng tháng ở màn nhà. Cố ý khác web: thẻ nhà giữ bố cục đã chốt 05/12/2026; Phân tích làm theo từng nhà, từng khu vực.

---

## 4. Tóm tắt việc nên làm

| Ưu tiên | Việc | Role | Đụng Report 3? |
|---|---|---|---|
| 1 | ✔ Đã thêm xem lịch loa ru | Expert | Không. Làm cho code khớp Report 3 |
| 2 | ✔ Đã đúng sẵn: không có khối thiết lập thiết bị / camera trong cài đặt nhà | Expert | Không |
| 3 | ✔ Đã đúng sẵn: relay và xác nhận cảnh báo chỉ hiện trạng thái, không có nút | Expert | Không |
| 4 | ✔ Đã ẩn hệ số fuzzy, tham số phát hiện, mức giảm tỷ lệ về tổ, luật thời tiết, lịch đếm | Tech | Không ("read" là được phép, không bắt buộc) |
| 5 | ✔ Đã gọn thẻ "Ngưỡng môi trường" (bỏ mô tả) | Tech | Không |
| 6 | Báo cáo tuần / tháng và tải PDF / CSV của Tech | Tech | **Có:** hỏi BA trước khi ẩn |
| 7 | ✔ Đã thêm "Yêu cầu xoá tài khoản" vào trang Tài khoản cơ bản (`ProfileBasicContent`, 09/12/2026) | Expert, Tech | Không. Làm cho code khớp AUTH-FR-012 |

Theo luật trong `mobile/CLAUDE.md`, các việc ở Expert (1–3) nằm trong file `Expert…` / `HouseExpert…`, còn các việc ở Tech (4–5) nằm trong file `Technician…` / `HouseTechnician…`. Không việc nào phải sửa màn của FO.

---

## Nguồn

- Report 3 §2.3, §2.4: `docs/reports/report3-srs.md`
- MaintainX, role Requester / Full User / Administrator; chỉ Administrator xem báo cáo: [User Roles and Permissions](https://help.getmaintainx.com/user-roles-and-permissions), [Operator role](https://help.getmaintainx.com/operator-user-role)
- Farmable, role Owner / Manager / Crew / Advisor: [what permissions can you assign team members](https://support.farmable.tech/en/articles/6227733-what-permissions-can-you-assign-team-members), [invite team members](https://support.farmable.tech/en/articles/16067679-how-do-i-invite-team-members-from-the-web-portal)
- Advisor chỉ thấy dữ liệu chủ trại chia sẻ (Phase): [intercom.help/phase](https://intercom.help/phase-486409ff79ef/en/articles/15577659)
- Agronomist toàn quyền một số mảng, chỉ đọc mảng khác (FarmQA): [Permission levels](https://support.farmqa.com/hc/en-us/articles/36805812880525-Breakdown-of-user-permissions)
- Advisor xem toàn bộ dữ liệu farm (GeoPard): [Organizations and Roles](https://docs.geopard.tech/geopard-tutorials/product-tour-web-app/organizations)
- Role Read Only (Farmbrite): [Roles and Permissions](https://help.farmbrite.com/help/how-can-i-create-a-user-with-limited-access-to-my-farmbrite-account)
- App kỹ thuật viên mở vào việc được giao, module theo role (Click Maint): [Mobile navigation](https://intercom.help/clickmaint/en/articles/8940348-mobile-navigation)
- My Tasks của kỹ thuật viên (Oracle): [Using Mobile Technician](https://docs.oracle.com/cd/F92336_01/fscm92pbr50/eng/fscm/fwkm/UsingMobileTechnician.html)
- App riêng theo role (Facilio): [mobile CMMS app](https://facilio.com/mobile-cmms-app)
- App nhà yến (bản thử nghiệm của trường, một role): [Smartlet (UTHM)](https://penerbit.uthm.edu.my/periodicals/index.php/peat/article/view/14647), [MQTT swiftlet house (Politap)](https://jurnal.politap.ac.id/index.php/aicoms/article/view/1788)
