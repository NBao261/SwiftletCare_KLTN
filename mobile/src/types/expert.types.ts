// Nhóm việc trong hàng việc của chuyên gia (GET /expert-activity/queue, Report 4 §5.4): cảnh báo suy luận chờ kết luận, thay
// đổi của chủ trại chờ duyệt, đề xuất hệ số, ngày lệch đánh giá, báo cáo chưa có kết luận, đề xuất luật thời tiết, hồ sơ nháp,
// luật khuyến nghị, mùa vụ chờ kết luận — khớp enum `kind` của api-spec
export type ExpertQueueKind =
  | 'alert_verdict'
  | 'parameter_review'
  | 'coefficient_proposal'
  | 'disagreeing_day'
  | 'report_conclusion'
  | 'weather_proposal'
  | 'profile_draft'
  | 'recommendation_rule'
  | 'season_conclusion'

// Một việc: id là cảnh báo, mục duyệt, đề xuất, ngày, báo cáo, nhà (đề xuất luật thời tiết), hồ sơ, luật hoặc mùa vụ
export interface ExpertQueueItem {
  id: string
  title: string
  house_name: string | null
  // Thời điểm ISO, hoặc ngày YYYY-MM-DD của ngày lệch
  at: string
  // Chủ trại đã nhắc chuyên gia việc này (BR-22 nhóm C)
  reminded: boolean
}

// Mỗi nhóm có tổng số và tối đa 5 việc đầu (việc đã được nhắc lên đầu, rồi mới nhất trước)
export interface ExpertQueueGroup {
  kind: ExpertQueueKind
  total: number
  items: ExpertQueueItem[]
}

export interface ExpertQueue {
  farm_id: string
  groups: ExpertQueueGroup[]
}
