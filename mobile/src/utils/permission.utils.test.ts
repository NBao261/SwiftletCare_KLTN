import { describe, expect, it } from '@jest/globals'
import type { Role, User } from '@/types'
import { canPerform } from '@/utils/permission.utils'

// Tài khoản mẫu chỉ khác nhau ở role
function buildUser(role: Role): User {
  return {
    _id: 'user-1',
    email: 'user@swiftletcare.dev',
    full_name: 'Nguyễn Vũ Len',
    role,
    is_active: true,
    notification_preferences: { push: true, telegram: false, quiet_hours: { start: '22:00', end: '06:00' } },
    created_at: '2026-10-30T00:00:00.000Z',
  }
}

describe('canPerform', () => {
  it('cả 3 role xem lại phiên đếm và nhật ký relay', () => {
    for (const action of ['viewCameraReplay', 'viewRelayLog'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(true)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action)).toBe(true)
    }
  })

  it('chủ trại và kỹ thuật viên chọn được ảnh từ thư viện, chuyên gia không gửi ảnh', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'pickPhotoFromLibrary')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'pickPhotoFromLibrary')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'pickPhotoFromLibrary')).toBe(false)
  })

  it('kỹ thuật viên nhận máy của kế hoạch lắp đặt nhưng không lập kế hoạch', () => {
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'receiveInstallation')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'manageInstallationPlan')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'receiveInstallation')).toBe(false)
  })

  it('chỉ Farm Owner được thiết lập thiết bị bằng QR (SF-01)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'setupDevice')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'setupDevice')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'setupDevice')).toBe(false)
  })

  it('chỉ Farm Owner được điều khiển tay relay; chuyên gia chỉ xem', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'controlRelay')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'controlRelay')).toBe(false)
  })

  it('chỉ Farm Owner được trả relay về tự động; chuyên gia chỉ xem', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'clearRelayOverride')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'clearRelayOverride')).toBe(false)
  })

  it('chuyên gia không tạo trang trại, nhà yến, không đăng ký camera, không xác nhận cảnh báo (BZ-16)', () => {
    for (const action of ['createFarm', 'createHouse', 'registerCamera', 'acknowledgeAlert'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(false)
    }
  })

  it('chỉ Farm Owner sửa, xoá farm và tạo zone', () => {
    for (const action of ['editFarm', 'deleteFarm', 'createZone'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(false)
    }
  })

  it('tham số của BR-22: chỉ chuyên gia sửa, ở mọi farm; chủ trại, kỹ thuật viên không (Report 3 4.10.0)', () => {
    const groupAActions = [
      'editThresholds',
      'editFuzzyTuning',
      'editDetectionTuning',
      'editBirdCountTuning',
      'editCountingSchedule',
      'editHealthLevels',
      'editConfigProfileDraft',
      'editRecommendationRules',
      'activateRecommendationRule',
      'editWeatherRules',
      'drawCountingRing',
      'applyCoefficientSuggestion',
      'decideParameterProposal',
    ] as const
    for (const action of groupAActions) {
      expect(canPerform(buildUser('FARM_OWNER'), action, { farmHasExpert: true })).toBe(false)
      expect(canPerform(buildUser('FARM_OWNER'), action, { farmHasExpert: false })).toBe(false)
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(false)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action, { farmHasExpert: true })).toBe(true)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action)).toBe(false)
    }
  })

  it('nhắc chuyên gia: chỉ chủ trại trên farm có chuyên gia (BR-22 nhóm C)', () => {
    for (const action of ['remindExpert'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action, { farmHasExpert: true })).toBe(true)
      expect(canPerform(buildUser('FARM_OWNER'), action, { farmHasExpert: false })).toBe(false)
      // Chưa biết farm có chuyên gia hay không thì không mở nút
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(false)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action, { farmHasExpert: true })).toBe(false)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action, { farmHasExpert: true })).toBe(false)
    }
  })

  it('vòng đếm: chỉ chuyên gia vẽ; chủ trại chỉ xem; kỹ thuật viên không thấy (VISION-FR-018, Report 3 4.10.0)', () => {
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'drawCountingRing', { farmHasExpert: true })).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'drawCountingRing', { farmHasExpert: false })).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewCountingRing', { farmHasExpert: false })).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewCountingRing')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewCountingRing')).toBe(false)
    // Chuyên gia mở màn ở chế độ xem, bấm Sửa mới chỉnh
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'editCountingRingAfterTap')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'editCountingRingAfterTap')).toBe(false)
  })

  it('chỉ chuyên gia viết kết luận báo cáo', () => {
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'writeConclusion')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'writeConclusion')).toBe(false)
  })

  it('cảnh báo: chủ trại xác nhận và cài thông báo; chuyên gia phán quyết', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'acknowledgeAlert')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'acknowledgeAlert')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'setAlertVerdict')).toBe(true)
    // BR-22: chủ trại phán quyết thay chỉ khi farm chưa có chuyên gia
    expect(canPerform(buildUser('FARM_OWNER'), 'setAlertVerdict', { farmHasExpert: true })).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'setAlertVerdict', { farmHasExpert: false })).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'setAlertVerdict')).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'editNotificationSettings')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'editNotificationSettings')).toBe(false)
  })

  it('tài khoản: trang đầy đủ và xem thành viên chỉ cho chủ trại; mời, gỡ chỉ chủ chính', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'viewOwnerProfile')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewOwnerProfile')).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewFarmMembers')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewFarmMembers')).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'manageFarmMembers', { isPrimaryOwner: true })).toBe(true)
    // Đồng sở hữu, hoặc chưa biết có phải chủ chính không, thì chỉ xem
    expect(canPerform(buildUser('FARM_OWNER'), 'manageFarmMembers', { isPrimaryOwner: false })).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'manageFarmMembers')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'manageFarmMembers', { isPrimaryOwner: true })).toBe(false)
  })

  it('kỹ thuật viên nhà yến (G-20): điều khiển tay, cài thông báo, dùng chuông; không sửa cấu hình, không lập thiết bị', () => {
    const technician = buildUser('FARM_TECHNICIAN')
    // G-21: xác nhận cảnh báo, trả lời kiểm tra tại chỗ, làm Work Order của nhà được giao; backend chưa cho xem bằng chứng,
    // gợi ý hệ số
    expect(canPerform(technician, 'acknowledgeAlert')).toBe(true)
    expect(canPerform(technician, 'answerOnsiteCheck')).toBe(true)
    expect(canPerform(technician, 'workOnWorkOrder')).toBe(true)
    expect(canPerform(technician, 'viewAssignedWorkOrdersOnly')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'answerOnsiteCheck')).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'workOnWorkOrder')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewAssignedWorkOrdersOnly')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewWorkOrders')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'workOnWorkOrder')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'answerOnsiteCheck')).toBe(false)
    // G-22: xem kế hoạch bảo trì ở nhà được giao; tạo, sửa kế hoạch là việc của chủ trại trên web
    expect(canPerform(technician, 'viewMaintenance')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewMaintenance')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewMaintenance')).toBe(true)
    // Chấm ngày, xem trạng thái ngày và báo cáo của nhà được giao (BR-31, G-11)
    expect(canPerform(technician, 'rateHealthDay')).toBe(true)
    expect(canPerform(technician, 'viewHealthReports')).toBe(true)
    expect(canPerform(technician, 'viewPendingRatings')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'rateHealthDay')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewPendingRatings')).toBe(false)
    expect(canPerform(technician, 'viewAlertEvidence')).toBe(false)
    expect(canPerform(technician, 'viewControlSuggestion')).toBe(false)
    expect(canPerform(technician, 'limitedToAssignedHouses')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'limitedToAssignedHouses')).toBe(false)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewHealthReports')).toBe(true)
    expect(canPerform(technician, 'controlRelay')).toBe(true)
    expect(canPerform(technician, 'clearRelayOverride')).toBe(true)
    expect(canPerform(technician, 'editNotificationSettings')).toBe(true)
    expect(canPerform(technician, 'viewBell')).toBe(true)
    expect(canPerform(technician, 'setAlertVerdict', { farmHasExpert: false })).toBe(false)
    expect(canPerform(technician, 'editThresholds')).toBe(false)
    expect(canPerform(technician, 'editFuzzyTuning')).toBe(false)
    expect(canPerform(technician, 'editDetectionTuning', { farmHasExpert: false })).toBe(false)
    // Lắp, dời, thay, gỡ thiết bị và địa chỉ camera ở nhà được giao (G-34)
    expect(canPerform(technician, 'setupDevice')).toBe(true)
    expect(canPerform(technician, 'registerCamera')).toBe(true)
    expect(canPerform(technician, 'createHouse')).toBe(false)
    expect(canPerform(technician, 'createZone')).toBe(false)
    expect(canPerform(technician, 'viewOwnerProfile')).toBe(false)
    expect(canPerform(technician, 'viewFarmMembers')).toBe(false)
    expect(canPerform(technician, 'viewOwnerTasks')).toBe(false)
  })

  it('chuyên gia dùng chung cây màn với chủ trại: chuông, tổng quan farm, đổi mật khẩu, lịch sử quyết định', () => {
    const expert = buildUser('DOMAIN_EXPERT')
    for (const action of ['viewBell', 'viewFarmOverview', 'changePassword', 'viewExpertActivity'] as const) {
      expect(canPerform(expert, action)).toBe(true)
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
    }
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewFarmOverview')).toBe(false)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewExpertActivity')).toBe(false)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'changePassword')).toBe(true)
  })

  it('việc chờ chuyên gia, duyệt đề xuất luật thời tiết, góp ý kế hoạch bảo trì: chỉ chuyên gia (BR-22 nhóm B, §2.4)', () => {
    for (const action of ['viewExpertQueue', 'reviewWeatherProposal', 'commentMaintenancePlan'] as const) {
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(true)
      expect(canPerform(buildUser('FARM_OWNER'), action, { farmHasExpert: false })).toBe(false)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action)).toBe(false)
    }
  })

  it('số việc còn chờ trên thanh tab và chuông: mọi role vào app', () => {
    for (const role of ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'] as const) {
      expect(canPerform(buildUser(role), 'viewPendingWork')).toBe(true)
    }
    expect(canPerform(null, 'viewPendingWork')).toBe(false)
  })

  it('hồ sơ cấu hình: chỉ chuyên gia soạn và duyệt, chỉ chủ trại áp; kỹ thuật viên không vào', () => {
    const owner = buildUser('FARM_OWNER')
    const expert = buildUser('DOMAIN_EXPERT')
    expect(canPerform(owner, 'editConfigProfileDraft', { farmHasExpert: false })).toBe(false)
    expect(canPerform(expert, 'editConfigProfileDraft')).toBe(true)
    expect(canPerform(expert, 'decideConfigProfile')).toBe(true)
    expect(canPerform(owner, 'decideConfigProfile', { farmHasExpert: false })).toBe(false)
    expect(canPerform(owner, 'applyConfigProfile')).toBe(true)
    expect(canPerform(expert, 'applyConfigProfile')).toBe(false)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewConfigProfiles')).toBe(false)
  })

  it('luật khuyến nghị: chỉ chuyên gia viết và bật / tắt; chủ trại chỉ xem (Report 3 4.10.0)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'viewRecommendationRules')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'activateRecommendationRule')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewRecommendationRules')).toBe(false)
  })

  it('độ khớp với người chấm: chủ trại, chuyên gia; kỹ thuật viên không (backend 403)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'viewHealthEvaluation')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewHealthEvaluation')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewHealthEvaluation')).toBe(false)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'exportHealthReport')).toBe(true)
  })

  it('xác nhận lô thu hoạch DRAFT và xem kỹ thuật viên phụ trách: chỉ chủ trại (HARVEST-FR-006, AUTH-FR-013)', () => {
    for (const action of ['confirmHarvest', 'viewHouseTechnicians'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action)).toBe(false)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(false)
    }
  })

  it('khởi động lại controller: chủ trại và kỹ thuật viên nhà được giao, chuyên gia không (FARM-FR-013)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'restartController')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'restartController')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'restartController')).toBe(false)
  })

  it('cài lại Wi-Fi của controller: chủ trại và kỹ thuật viên nhà được giao, chuyên gia không (FARM-FR-003b)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'reconfigureWifi')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'reconfigureWifi')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'reconfigureWifi')).toBe(false)
  })

  it('giai đoạn nhà: chủ trại và chuyên gia đổi, kỹ thuật viên chỉ xem (FARM-FR-014)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'setHouseStage')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'setHouseStage')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'setHouseStage')).toBe(false)
  })

  it('phiếu công việc: chỉ chủ trại mở tay và duyệt, mở lại, huỷ, giao lại (OPS-FR-001, 004)', () => {
    for (const action of ['createWorkOrder', 'decideWorkOrder'] as const) {
      expect(canPerform(buildUser('FARM_OWNER'), action)).toBe(true)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), action)).toBe(false)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), action)).toBe(false)
    }
  })

  it('khuyến nghị: mọi role xem (kỹ thuật viên chỉ nhà được giao); chỉ chủ trại quyết (EXPERT-FR-017, 018)', () => {
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewRecommendations')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewRecommendations')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'decideRecommendation')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'decideRecommendation')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'decideRecommendation')).toBe(false)
  })

  it('luật thời tiết: chỉ chuyên gia đặt (Report 3 4.10.0)', () => {
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'editWeatherRules', { farmHasExpert: true })).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'editWeatherRules', { farmHasExpert: false })).toBe(false)
  })

  it('xem ngày lệch: chủ trại dù farm có chuyên gia hay không, chuyên gia; kỹ thuật viên không (api-spec, như web)', () => {
    for (const farmHasExpert of [true, false]) {
      expect(canPerform(buildUser('FARM_OWNER'), 'viewDisagreements', { farmHasExpert })).toBe(true)
      expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewDisagreements', { farmHasExpert })).toBe(true)
      expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewDisagreements', { farmHasExpert })).toBe(false)
    }
  })

  it('màn riêng của kỹ thuật viên chỉ chọn cho kỹ thuật viên', () => {
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewTechnicianWork')).toBe(true)
    expect(canPerform(buildUser('FARM_OWNER'), 'viewTechnicianWork', { farmHasExpert: false })).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewTechnicianWork')).toBe(false)
  })

  it('xem màn Kiểm chứng cảnh báo: chủ trại dù farm có chuyên gia hay không, chuyên gia; kỹ thuật viên không', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'viewAlertVerdicts')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewAlertVerdicts')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewAlertVerdicts')).toBe(false)
  })

  it('ghim nhà lên đầu danh sách: cả ba vai trò của mobile (kỹ thuật viên chỉ nhà được giao, backend lọc)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'pinHouse')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'pinHouse')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'pinHouse')).toBe(true)
    expect(canPerform(buildUser('ADMIN'), 'pinHouse')).toBe(false)
  })

  it('loa ru: chuyên gia chỉ xem, chỉ chủ trại sửa lịch và bài (Report 3 §2.4, ENV-FR-013b/c)', () => {
    expect(canPerform(buildUser('FARM_OWNER'), 'viewLullaby')).toBe(true)
    expect(canPerform(buildUser('FARM_TECHNICIAN'), 'viewLullaby')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'viewLullaby')).toBe(true)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'editSpeakerSchedule')).toBe(false)
    expect(canPerform(buildUser('DOMAIN_EXPERT'), 'manageLullabyTracks')).toBe(false)
  })

  it('chưa đăng nhập thì không được thao tác nào', () => {
    expect(canPerform(null, 'setupDevice')).toBe(false)
  })
})
