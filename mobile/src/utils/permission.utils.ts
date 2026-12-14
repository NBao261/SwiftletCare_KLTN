import type { Role, User } from '@/types'

// Thao tác cần kiểm quyền trên mobile — thêm dần theo bảng ở MOBILE_GUIDE 2.1
export type PermissionAction =
  | 'setupDevice'
  | 'printFloorCode'
  | 'editSpeakerSchedule'
  | 'manageLullabyTracks'
  | 'viewLullaby'
  | 'controlRelay'
  | 'clearRelayOverride'
  | 'viewOwnerTasks'
  | 'viewPendingRatings'
  | 'createFarm'
  | 'createHouse'
  | 'registerCamera'
  | 'editFarm'
  | 'deleteFarm'
  | 'createZone'
  | 'editHouse'
  | 'pinHouse'
  | 'deleteHouse'
  | 'editThresholds'
  | 'editFuzzyTuning'
  | 'editDetectionTuning'
  | 'editBirdCountTuning'
  | 'applyCoefficientSuggestion'
  | 'writeConclusion'
  | 'rateHealthDay'
  | 'acknowledgeAlert'
  | 'setAlertVerdict'
  | 'viewAlertVerdicts'
  | 'editNotificationSettings'
  | 'viewOwnerProfile'
  | 'viewBell'
  | 'viewHealthReports'
  | 'viewAlertEvidence'
  | 'viewCameraReplay'
  | 'manageInstallationPlan'
  | 'manageHouseTechnicians'
  | 'receiveInstallation'
  | 'viewRelayLog'
  | 'viewControlSuggestion'
  | 'limitedToAssignedHouses'
  | 'viewFarmMembers'
  | 'manageFarmMembers'
  | 'drawCountingRing'
  | 'viewCountingRing'
  | 'editCountingRingAfterTap'
  | 'answerOnsiteCheck'
  | 'viewWorkOrders'
  | 'viewOpsMetrics'
  | 'workOnWorkOrder'
  | 'viewAssignedWorkOrdersOnly'
  | 'viewMaintenance'
  | 'recordHarvest'
  | 'editAnyHarvest'
  | 'confirmHarvest'
  | 'restartController'
  | 'reconfigureWifi'
  | 'retryControllerOta'
  | 'setHouseStage'
  | 'viewHouseTechnicians'
  | 'createWorkOrder'
  | 'decideWorkOrder'
  | 'viewRecommendations'
  | 'decideRecommendation'
  | 'editWeatherRules'
  | 'editCountingSchedule'
  | 'editHealthLevels'
  | 'viewDisagreements'
  | 'viewHealthLevels'
  | 'viewFarmOverview'
  | 'remindExpert'
  | 'editQuietHours'
  | 'viewExpertQueue'
  | 'viewPendingWork'
  | 'viewHealthEvaluation'
  | 'exportHealthReport'
  | 'viewConfigProfiles'
  | 'editConfigProfileDraft'
  | 'decideConfigProfile'
  | 'decideParameterProposal'
  | 'applyConfigProfile'
  | 'viewRecommendationRules'
  | 'editRecommendationRules'
  | 'activateRecommendationRule'
  | 'viewExpertActivity'
  | 'reviewWeatherProposal'
  | 'changePassword'
  | 'commentMaintenancePlan'
  | 'viewTechnicianWork'
  | 'manageMaintenancePlans'
  | 'pickPhotoFromLibrary'

// Role được làm từng thao tác (Report 3 §2.4); Admin không vào app. Farm Technician (G-20) chỉ thấy và thao tác trên nhà được
// giao — backend chỉ trả nhà, tầng, thiết bị, cảnh báo của các nhà đó và trả 403 ở nhà khác (AUTH-FR-013)
const ALLOWED_ROLES: Record<PermissionAction, readonly Role[]> = {
  // Thiết lập thiết bị bằng QR, dời tầng, thay, gỡ, khôi phục controller (SF-01, FARM-FR-007b/008): Farm Owner và kỹ thuật viên
  // ở nhà được giao (G-34, backend 403 ở nhà khác); Domain Expert chỉ xem thiết bị
  setupDevice: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // In nhãn mã QR tầng để dán ở tầng (FARM-FR-011): chủ trại, như nút "In mã QR tầng" ở trang khu vực của web
  printFloorCode: ['FARM_OWNER'],
  // Lịch loa ru, âm lượng (ENV-FR-013b) và bài loa ru — chọn, đánh dấu thẻ SD, phát thử, xoá (ENV-FR-013c): chỉ Farm Owner (api-spec)
  editSpeakerSchedule: ['FARM_OWNER'],
  manageLullabyTracks: ['FARM_OWNER'],
  // Xem lịch và danh mục bài loa ru: Farm Owner, kỹ thuật viên nhà được giao, chuyên gia chỉ xem (Report 3 §2.4 "read"; backend
  // GET …/audio-tracks cho mọi thành viên farm)
  viewLullaby: ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'],
  // Điều khiển tay một relay (ENV-FR-016): Farm Owner và kỹ thuật viên nhà được giao, chuyên gia chỉ xem (Report 3 §2.4)
  controlRelay: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Trả relay về tự động (ENV-FR-018): cùng quyền với điều khiển tay
  clearRelayOverride: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Khối "Đánh giá ngày" và "Báo cáo mới" ở Trang chủ: việc của chủ trại
  viewOwnerTasks: ['FARM_OWNER'],
  // Ngày chờ mình chấm trong khối "Đánh giá ngày" (BR-31): người chấm — chủ trại và kỹ thuật viên của nhà được giao
  viewPendingRatings: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Tạo trang trại, nhà yến (FARM-FR-001, 002): chỉ chủ trại — Admin không tạo farm thay chủ (Report 3 §8)
  createFarm: ['FARM_OWNER'],
  createHouse: ['FARM_OWNER'],
  // Đăng ký, gỡ camera AI và nhập địa chỉ camera IP của nhà (FARM-FR-004, 004b, MF-06): chủ trại và kỹ thuật viên ở nhà được
  // giao (G-34); chuyên gia chỉ xem
  registerCamera: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Sửa thông tin, toạ độ farm (FARM-FR-001): chỉ chủ trại
  editFarm: ['FARM_OWNER'],
  // Xoá farm: chỉ chủ trại, và backend chỉ cho chủ chính (màn kiểm thêm owner_id)
  deleteFarm: ['FARM_OWNER'],
  // Tạo zone trong nhà (FARM-FR-002): chỉ chủ trại
  createZone: ['FARM_OWNER'],
  // Sửa tên, số tầng, xoá nhà và zone (FARM-FR-002): chỉ chủ trại; còn thiết bị đang dùng thì backend chặn xoá
  editHouse: ['FARM_OWNER'],
  deleteHouse: ['FARM_OWNER'],
  // Ghim nhà lên đầu danh sách (GET/PUT/DELETE /farms/houses/…/pin): ba vai trò của mobile, kỹ thuật viên chỉ nhà được giao
  pinHouse: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Tham số của BR-22 nhóm A, B (Report 3 4.10.0, 09/12/2026): chỉ chuyên gia đặt, ở mọi farm. Farm chưa có chuyên gia thì giá trị
  // giữ nguyên tới khi có chuyên gia; chủ trại chỉ xem (backend 403). Ngưỡng, hệ số fuzzy (ENV-FR-006, 021), tham số phát hiện
  // của zone và mức giảm tỷ lệ về tổ của nhà (EXPERT-FR-008)
  editThresholds: ['DOMAIN_EXPERT'],
  editFuzzyTuning: ['DOMAIN_EXPERT'],
  editDetectionTuning: ['DOMAIN_EXPERT'],
  editBirdCountTuning: ['DOMAIN_EXPERT'],
  // Vẽ, chỉnh, xoá vòng đếm của camera (VISION-FR-018): chỉ chuyên gia. Chủ trại xem; kỹ thuật viên không thấy nút vòng đếm
  drawCountingRing: ['DOMAIN_EXPERT'],
  // Mở màn vòng đếm để xem vòng đang dùng và lịch sử (Report 3 §2.4 "read"): chủ trại chỉ xem
  viewCountingRing: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Màn vòng đếm mở ở chế độ xem, bấm "Sửa vòng đếm" mới chỉnh (user, 09/12/2026): chuyên gia
  editCountingRingAfterTap: ['DOMAIN_EXPERT'],
  // Áp dụng gợi ý hệ số (EXPERT-FR-011): chỉ chuyên gia, ở mọi farm (Report 3 4.10.0)
  applyCoefficientSuggestion: ['DOMAIN_EXPERT'],
  // Viết kết luận báo cáo (EXPERT-FR-006): chỉ chuyên gia
  writeConclusion: ['DOMAIN_EXPERT'],
  // Chấm, bỏ qua, ghi chú trạng thái ngày của nhà (EXPERT-FR-012, BR-31, Report 3 4.2.0): Farm Owner và Farm Technician của
  // nhà được giao (backend ASSESSOR_ROLES); chuyên gia xem các ngày lệch thay vì chấm, Admin không vào app
  rateHealthDay: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Xác nhận đã biết cảnh báo, kèm nguyên nhân tại chỗ (ALERT-FR-009, 018): chủ trại và kỹ thuật viên nhà được giao (backend
  // G-21, nhà khác 403); chuyên gia 403
  acknowledgeAlert: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Trả lời yêu cầu kiểm tra tại chỗ cảnh báo suy luận (EXPERT-FR-021): chỉ thợ được giao nhà; chủ trại, chuyên gia 403
  answerOnsiteCheck: ['FARM_TECHNICIAN'],
  // Xem Work Order (OPS-FR-001…004): chủ trại, chuyên gia (đọc), kỹ thuật viên (nhà được giao)
  viewWorkOrders: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // MTTA, MTTR, bảo trì đúng hạn (OPS-FR-009, GET /work-orders/metrics): chủ trại, chuyên gia; kỹ thuật viên 403
  viewOpsMetrics: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Bắt đầu, báo xong Work Order (OPS-FR-002): kỹ thuật viên nhà được giao và chủ trại
  workOnWorkOrder: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Khối Work Order ở Trang chủ đếm việc giao cho chính mình: kỹ thuật viên; chủ trại đếm cả farm
  viewAssignedWorkOrdersOnly: ['FARM_TECHNICIAN'],
  // Xem kế hoạch bảo trì, đến hạn, lịch sử ghi (OPS-FR-005…008, G-22): chủ trại, chuyên gia, kỹ thuật viên nhà được giao; tạo, sửa
  // kế hoạch và duyệt Work Order phòng ngừa (một lần ghi bảo trì) là việc của chủ trại trên web
  viewMaintenance: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Ghi lần thu hoạch (HARVEST-FR-001): chủ trại (CONFIRMED ngay) và kỹ thuật viên nhà được giao (DRAFT chờ xác nhận); chuyên gia
  // chỉ đọc (Report 3 §2.4)
  recordHarvest: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Sửa, xoá mọi lô thu hoạch (HARVEST-FR-005): chủ trại; kỹ thuật viên chỉ lô DRAFT của chính mình (utils/harvest canEditHarvestRun)
  editAnyHarvest: ['FARM_OWNER'],
  // Xác nhận lô DRAFT do kỹ thuật viên ghi (HARVEST-FR-006): chỉ chủ trại; kỹ thuật viên 403
  confirmHarvest: ['FARM_OWNER'],
  // Khởi động lại controller từ xa (FARM-FR-013): chủ trại và kỹ thuật viên nhà được giao; chuyên gia không gửi lệnh
  restartController: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Cài lại Wi-Fi khi nhà yến đổi Wi-Fi (FARM-FR-003b): chủ trại và kỹ thuật viên nhà được giao, ngay tại nhà yến
  reconfigureWifi: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Gửi lại bản firmware Quản trị viên đã gửi mà không lên được (POST …/ota/retry, FARM-FR-013); mới có ở sheet của kỹ thuật viên
  retryControllerOta: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Đặt giai đoạn nhà Đang dẫn dụ / Đã có chim (FARM-FR-014): chủ trại và chuyên gia; kỹ thuật viên chỉ xem
  setHouseStage: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Tên kỹ thuật viên phụ trách nhà (AUTH-FR-013): chủ trại thấy cả danh sách thành viên; giao, đổi người làm ở web
  viewHouseTechnicians: ['FARM_OWNER'],
  // Mở phiếu công việc bằng tay (OPS-FR-001): chỉ chủ trại
  createWorkOrder: ['FARM_OWNER'],
  // Duyệt, mở lại, huỷ, giao lại phiếu (OPS-FR-004): chỉ chủ trại; kỹ thuật viên làm phiếu, chuyên gia chỉ đọc
  decideWorkOrder: ['FARM_OWNER'],
  // Xem khuyến nghị (EXPERT-FR-017): chủ trại, chuyên gia xem cả farm; kỹ thuật viên chỉ xem nhà được giao (backend lọc theo
  // houseId hoặc farmId), không quyết
  viewRecommendations: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Chấp nhận hoặc từ chối khuyến nghị (EXPERT-FR-018): chỉ chủ trại
  decideRecommendation: ['FARM_OWNER'],
  // Luật bù thời tiết (ENV-FR-030), lịch đếm (VISION-FR-019), mức chỉ số sức khỏe (EXPERT-FR-022): chỉ chuyên gia đặt, ở mọi farm
  // (Report 3 4.10.0); chủ trại và kỹ thuật viên chỉ xem
  editWeatherRules: ['DOMAIN_EXPERT'],
  editCountingSchedule: ['DOMAIN_EXPERT'],
  editHealthLevels: ['DOMAIN_EXPERT'],
  // Xem ngày lệch và độ khớp (EXPERT-FR-022, ANALYTICS-FR-014): chủ trại dù farm có chuyên gia hay không (api-spec, như web),
  // chuyên gia; kỹ thuật viên 403
  viewDisagreements: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Xem mức chỉ số sức khỏe của nhà (GET health-levels): chủ trại, chuyên gia; kỹ thuật viên 403
  viewHealthLevels: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Tổng quan farm hôm nay trên thẻ nhà (ANALYTICS-FR-015): chủ trại và chuyên gia (đọc); kỹ thuật viên 403
  viewFarmOverview: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Phán quyết cảnh báo suy luận (EXPERT-FR-003): chuyên gia; chủ trại chỉ khi farm chưa có chuyên gia (BR-22)
  setAlertVerdict: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Xem màn Kiểm chứng cảnh báo (như trang cùng tên của web, EXPERT_DECISION_ROLES): chủ trại dù farm có chuyên gia hay không — có
  // chuyên gia thì chủ trại nhắc, không thì kết luận (setAlertVerdict) — và chuyên gia; kỹ thuật viên không
  viewAlertVerdicts: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Nhắc chuyên gia kết luận cảnh báo suy luận, báo cáo, mùa vụ (POST /expert-activity/reminders): chủ trại trên farm có chuyên
  // gia (BR-22 nhóm C)
  remindExpert: ['FARM_OWNER'],
  // Việc chờ chuyên gia (GET /expert-activity/queue): chỉ chuyên gia; tab Cảnh báo của chuyên gia mặc định lọc "Chờ quyết định"
  viewExpertQueue: ['DOMAIN_EXPERT'],
  // Số việc còn chờ trên thanh tab (Trang chủ, Trang trại) và nhãn "Cần xử lý" của thông báo (user, 01/12/2026): mọi role vào app,
  // mỗi role đếm việc của chính nó
  viewPendingWork: ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'],
  // Độ khớp của hệ thống với người chấm (GET /health-reports/evaluation, ANALYTICS-FR-014): chủ trại, chuyên gia; kỹ thuật viên 403
  viewHealthEvaluation: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Chia sẻ báo cáo sức khỏe ra PDF / CSV (EXPERT-FR-013): chủ trại, chuyên gia; kỹ thuật viên ở nhà được giao (backend lọc nhà)
  exportHealthReport: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Hồ sơ cấu hình (EXPERT-FR-014, 015): chủ trại và chuyên gia xem; chỉ chuyên gia soạn, duyệt và lưu trữ, ở mọi farm (Report 3
  // 4.10.0, backend 403 với chủ trại); chỉ chủ trại áp hồ sơ đã duyệt cho các nhà
  viewConfigProfiles: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  editConfigProfileDraft: ['DOMAIN_EXPERT'],
  decideConfigProfile: ['DOMAIN_EXPERT'],
  // Áp hoặc bác đề xuất sửa thông số từ hiện trường (OPS-FR-010, EXPERT-FR-023): chỉ chuyên gia; farm chưa có chuyên gia thì đề
  // xuất chờ (Report 3 4.10.0)
  decideParameterProposal: ['DOMAIN_EXPERT'],
  applyConfigProfile: ['FARM_OWNER'],
  // Luật khuyến nghị (EXPERT-FR-016): chủ trại và chuyên gia xem; chỉ chuyên gia viết, sửa, bật / tắt, ở mọi farm (Report 3 4.10.0)
  viewRecommendationRules: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  editRecommendationRules: ['DOMAIN_EXPERT'],
  activateRecommendationRule: ['DOMAIN_EXPERT'],
  // Lịch sử quyết định của chuyên gia (EXPERT-FR-009): chủ trại xem để biết, chuyên gia xem việc của chính mình
  viewExpertActivity: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Duyệt, từ chối đề xuất luật thời tiết của chủ trại (POST …/weather-rules/proposal/approve|reject, BR-22 nhóm B): chuyên gia
  reviewWeatherProposal: ['DOMAIN_EXPERT'],
  // Đổi mật khẩu (AUTH-FR-005): mọi role vào app
  changePassword: ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'],
  // Góp ý kế hoạch bảo trì (POST /maintenance/plans/{id}/comments, Report 3 §2.4 "comment"): chỉ chuyên gia
  commentMaintenancePlan: ['DOMAIN_EXPERT'],
  // Màn riêng của kỹ thuật viên (Trang chủ, Nhà được giao, màn nhà 3 tab Việc · Thiết bị · Lịch sử, Thiết bị và tham số, tab Công
  // việc, chi tiết phiếu, Khuyến nghị, Sức khoẻ, Thu hoạch, Đánh giá ngày; không có Phân tích): route chung chọn màn ở gốc bằng quyền
  // này, để màn của chủ trại hay chuyên gia đổi thì màn kỹ thuật viên không đổi theo
  viewTechnicianWork: ['FARM_TECHNICIAN'],
  // Tạo, sửa, xoá kế hoạch bảo trì (POST/PUT/DELETE /maintenance/plans, OPS-FR-005): chỉ chủ trại, như web
  manageMaintenancePlans: ['FARM_OWNER'],
  // Kênh push, Telegram, giờ yên lặng (ALERT-FR-005, 006, 013): chủ trại và kỹ thuật viên (nhận cảnh báo đầu tiên của nhà được
  // giao); chuyên gia không nhận push, Telegram
  editNotificationSettings: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Giờ yên lặng (ALERT-FR-006, Report 3 §2.4): chỉ chủ trại; kỹ thuật viên chỉ chọn kênh, backend trả 403
  editQuietHours: ['FARM_OWNER'],
  // Trang Tài khoản đầy đủ (hồ sơ, lối tắt, thành viên, bảo mật): làm cho Farm Owner; Domain Expert, kỹ thuật viên giữ trang cơ bản
  viewOwnerProfile: ['FARM_OWNER'],
  // Chuông: hộp thông báo của mọi role (chuyên gia nhận cảnh báo suy luận và quyết định trong app, EXPERT-FR-007); phần cảnh
  // báo chờ xác nhận chỉ cho người xác nhận được (acknowledgeAlert)
  viewBell: ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'],
  // Trạng thái ngày, báo cáo sức khỏe theo nhà (EXPERT-FR-005, ANALYTICS-FR-012): kỹ thuật viên chỉ thấy nhà được giao (backend)
  viewHealthReports: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Bằng chứng cảnh báo suy luận, gợi ý hệ số: backend chỉ cho chủ trại và chuyên gia (/alerts/{id}/evidence, /health-reports/preview,
  // /analytics/control/suggestion trả 403 cho kỹ thuật viên) — mở cho kỹ thuật viên khi backend mở
  viewAlertEvidence: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Xem lại phiên đếm đã ghi (VISION-FR-021): cả 3 role chỉ xem; kỹ thuật viên chỉ nhà được giao (backend 403 ở nhà khác)
  viewCameraReplay: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  // Kế hoạch lắp đặt (FARM-FR-016…019): chủ trại lập, sửa, gửi, huỷ kế hoạch
  manageInstallationPlan: ['FARM_OWNER'],
  // Giao kỹ thuật viên vào nhà, đặt thợ chính, xếp lịch trực (AUTH-FR-013, 014): mọi chủ trại của farm, kể cả đồng sở hữu
  manageHouseTechnicians: ['FARM_OWNER'],
  // Nhận máy của kế hoạch lắp đặt bằng quét nhãn, báo thiếu hay hỏng (FARM-FR-018, 019): chủ trại và kỹ thuật viên của nhà được
  // giao (backend 403 ở nhà khác); kỹ thuật viên không lập, sửa, gửi hay huỷ kế hoạch
  receiveInstallation: ['FARM_OWNER', 'FARM_TECHNICIAN'],
  // Nhật ký relay và rà soát đóng cắt (ENV-FR-031, ANALYTICS-FR-018, 019): cả 3 role chỉ xem; kỹ thuật viên chỉ nhà được giao và
  // không mở đề xuất hệ số (getProposalsTarget trả null)
  viewRelayLog: ['FARM_OWNER', 'DOMAIN_EXPERT', 'FARM_TECHNICIAN'],
  viewControlSuggestion: ['FARM_OWNER', 'DOMAIN_EXPERT'],
  // Chỉ thấy các nhà được giao (AUTH-FR-013): danh sách trống nghĩa là chưa được giao nhà, không phải farm chưa có nhà
  limitedToAssignedHouses: ['FARM_TECHNICIAN'],
  // Xem thành viên farm: Farm Owner (GET /farms/{id} chỉ trả bản ghi của chính chuyên gia)
  viewFarmMembers: ['FARM_OWNER'],
  // Mời, gỡ thành viên (AUTH-FR-005, EXPERT-FR-001): Farm Owner và phải là chủ chính, xem PRIMARY_OWNER_ONLY
  manageFarmMembers: ['FARM_OWNER'],
  // Chọn ảnh từ thư viện của máy ngoài chụp bằng camera, như ô chọn file của web (10/12/2026): chủ trại, và kỹ thuật viên từ
  // 13/12/2026 (ảnh chụp lúc mất sóng ở nhà yến, gửi sau khi có mạng — web cũng cho kỹ thuật viên chọn file)
  pickPhotoFromLibrary: ['FARM_OWNER', 'FARM_TECHNICIAN'],
}

// Thao tác chủ trại chỉ được làm khi farm chưa có chuyên gia (BR-22, Report 3 4.10.0): chỉ còn kết luận cảnh báo suy luận. Tham số,
// luật, hồ sơ và đề xuất là của chuyên gia ở mọi farm (ALLOWED_ROLES chỉ có DOMAIN_EXPERT)
const FARM_OWNER_WITHOUT_EXPERT: ReadonlySet<PermissionAction> = new Set(['setAlertVerdict'])

// Thao tác chủ trại chỉ làm khi farm có chuyên gia (BR-22 nhóm C): nhắc chuyên gia; farm chưa có thì chủ tự quyết
const FARM_OWNER_WITH_EXPERT: ReadonlySet<PermissionAction> = new Set(['remindExpert'])

// Thao tác backend chỉ cho Primary Owner (người tạo farm); đồng sở hữu chỉ xem
const PRIMARY_OWNER_ONLY: ReadonlySet<PermissionAction> = new Set(['manageFarmMembers'])

export interface PermissionContext {
  // Farm đang xem có Domain Expert còn hoạt động (utils/farm.utils farmHasExpert, has_active_expert của GET /farms)
  farmHasExpert?: boolean
  // Người dùng là Primary Owner của farm đang xem (farm.owner_id === user._id)
  isPrimaryOwner?: boolean
}

// Chỗ duy nhất quyết định nút thao tác nào hiện — màn hình không tự so user.role
export function canPerform(user: User | null, action: PermissionAction, context: PermissionContext = {}): boolean {
  if (!user) return false
  if (!ALLOWED_ROLES[action].includes(user.role)) return false
  if (user.role === 'FARM_OWNER' && FARM_OWNER_WITHOUT_EXPERT.has(action)) return context.farmHasExpert === false
  if (user.role === 'FARM_OWNER' && FARM_OWNER_WITH_EXPERT.has(action)) return context.farmHasExpert === true
  if (PRIMARY_OWNER_ONLY.has(action)) return context.isPrimaryOwner === true
  return true
}
