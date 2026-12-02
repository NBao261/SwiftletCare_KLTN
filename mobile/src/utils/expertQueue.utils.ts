import type { Href } from 'expo-router'
import type {
  Alert,
  ExpertQueueGroup,
  ExpertQueueItem,
  ExpertQueueKind,
  HealthDisagreementDay,
  HouseHealthReportKind,
  HouseHealthReportSummary,
  ParameterReview,
  ParameterReviewGroup,
} from '@/types'
import type { SettingsSectionKind } from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'

// Nhóm làm trên mobile, theo thứ tự hiện trên màn Việc chờ chuyên gia (việc có hạn trước: cảnh báo, rồi duyệt)
export const MOBILE_QUEUE_KINDS: readonly ExpertQueueKind[] = [
  'alert_verdict',
  'parameter_review',
  'coefficient_proposal',
  'weather_proposal',
  'profile_draft',
  'recommendation_rule',
  'report_conclusion',
  'disagreeing_day',
  'season_conclusion',
]

const KIND_LABELS: Record<ExpertQueueKind, string> = {
  alert_verdict: 'Cảnh báo chờ kết luận',
  parameter_review: 'Thay đổi của chủ trại chờ duyệt',
  coefficient_proposal: 'Gợi ý hệ số chờ duyệt',
  disagreeing_day: 'Ngày lệch đánh giá',
  report_conclusion: 'Báo cáo chờ kết luận',
  weather_proposal: 'Đề xuất luật bù thời tiết',
  profile_draft: 'Hồ sơ cấu hình chờ duyệt',
  recommendation_rule: 'Luật khuyến nghị chờ bật',
  season_conclusion: 'Mùa vụ chờ kết luận',
}

export function getExpertQueueKindLabel(kind: ExpertQueueKind): string {
  return t(KIND_LABELS[kind])
}

// Nhóm của một loại việc; server không trả nhóm thì coi như không có việc
export function findQueueGroup(groups: readonly ExpertQueueGroup[], kind: ExpertQueueKind): ExpertQueueGroup | undefined {
  return groups.find(group => group.kind === kind)
}

// Cùng khoảng ngày lệch của hàng việc chờ (backend expertQueue.service DISAGREEMENT_DAYS)
export const QUEUE_DISAGREEMENT_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

// Khoảng ngày lệch tính tới hôm nay (YYYY-MM-DD giờ Việt Nam), tính cả hai đầu
export function getDisagreementWindow(today: string): { from: string; to: string } {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - (QUEUE_DISAGREEMENT_DAYS - 1) * DAY_MS).toISOString().slice(0, 10)
  return { from, to: today }
}

// Tiêu đề viết như hàng việc chờ của backend (tiếng Việt), rồi dịch lúc hiện như các việc khác
const REPORT_KIND_TEXT: Record<HouseHealthReportKind, string> = {
  DAILY: 'ngày',
  WEEKLY: 'tuần',
  MONTHLY: 'tháng',
  CUSTOM: 'theo yêu cầu',
}
const toDayLabel = (date: string) => date.split('-').reverse().join('/')

// Một báo cáo chờ kết luận của danh sách đầy đủ → một việc; "đã nhắc" lấy từ hàng việc chờ (danh sách báo cáo không có)
export function reportToQueueItem(report: HouseHealthReportSummary, reminded: boolean): ExpertQueueItem {
  return {
    id: report._id,
    title: `Báo cáo ${REPORT_KIND_TEXT[report.kind]} đến ${toDayLabel(report.period_end)}`,
    house_name: report.house_name,
    at: report.generated_at,
    reminded,
  }
}

// Một cảnh báo chờ kết luận của danh sách đầy đủ → một việc (hàng việc chờ chỉ có 5 việc đầu; cảnh báo đã đóng chưa kết luận vẫn là
// việc, nên tab Việc của màn nhà lấy danh sách này để số trên tab khớp nội dung — user, 02/12/2026)
export function alertToQueueItem(alert: Alert, houseName: string | null): ExpertQueueItem {
  return {
    id: alert._id,
    title: alert.title,
    house_name: houseName,
    at: alert.last_seen_at ?? alert.created_at,
    reminded: Boolean(alert.expert_reminded_at),
  }
}

// Một ngày lệch của danh sách đầy đủ → một việc
export function disagreementToQueueItem(day: HealthDisagreementDay): ExpertQueueItem {
  return {
    id: day.day_id,
    title: `Ngày ${toDayLabel(day.date)} lệch đánh giá`,
    house_name: day.house_name,
    at: day.date,
    reminded: false,
  }
}

// Gộp việc chờ của nhiều farm (chip "Tất cả trang trại"): mỗi nhóm cộng tổng số, việc của mọi farm vào chung một danh sách
export function mergeQueueGroups(groupsList: readonly (readonly ExpertQueueGroup[])[]): ExpertQueueGroup[] {
  const merged = new Map<ExpertQueueKind, ExpertQueueGroup>()
  for (const groups of groupsList) {
    for (const group of groups) {
      const current = merged.get(group.kind)
      merged.set(
        group.kind,
        current ? { kind: group.kind, total: current.total + group.total, items: [...current.items, ...group.items] } : group,
      )
    }
  }
  // Việc của nhiều farm trộn chung một thứ tự như hàng việc chờ của backend: việc chủ trại đã nhắc lên đầu, rồi mới nhất trước
  return [...merged.values()].map(group => ({ ...group, items: [...group.items].sort(compareQueueItems) }))
}

// Đã nhắc trước, rồi mới nhất trước (at là thời điểm ISO, hoặc ngày YYYY-MM-DD của ngày lệch — so chuỗi đúng thứ tự thời gian)
function compareQueueItems(first: ExpertQueueItem, second: ExpertQueueItem): number {
  if (first.reminded !== second.reminded) return first.reminded ? -1 : 1
  return second.at.localeCompare(first.at)
}

// Câu tóm tắt dưới khối Trang chủ: hai nhóm đông nhất kèm số, ví dụ "3 cảnh báo chờ kết luận · 1 thay đổi chờ duyệt"
const SUMMARY_LABELS: Partial<Record<ExpertQueueKind, string>> = {
  alert_verdict: '{count} cảnh báo chờ kết luận',
  parameter_review: '{count} thay đổi chờ duyệt',
  coefficient_proposal: '{count} gợi ý hệ số',
  weather_proposal: '{count} đề xuất luật thời tiết',
  report_conclusion: '{count} báo cáo chờ kết luận',
  disagreeing_day: '{count} ngày lệch',
  season_conclusion: '{count} mùa vụ chờ kết luận',
}

export function summarizeExpertQueue(groups: readonly ExpertQueueGroup[], maxParts: number = 2): string {
  return MOBILE_QUEUE_KINDS.map(kind => ({ kind, total: findQueueGroup(groups, kind)?.total ?? 0 }))
    .filter(entry => entry.total > 0)
    .slice(0, maxParts)
    .map(entry => t(SUMMARY_LABELS[entry.kind] ?? '{count}', { count: entry.total }))
    .join(' · ')
}

// Mục cài đặt nhà sửa nhóm của một mục duyệt; vòng đếm vẽ trên khung camera ở màn một nhà nên không có mục
const REVIEW_SECTIONS: Record<ParameterReviewGroup, SettingsSectionKind | null> = {
  thresholds: 'thresholds',
  fuzzy: 'fuzzy',
  detection: 'detection',
  return_rate_drop: 'bird-count',
  health_levels: 'health-levels',
  counting_schedule: 'counting-schedule',
  counting_ring: null,
}

// Nút "Chỉnh thêm" của một mục duyệt: mở đúng mục trong Cài đặt nhà ở chế độ sửa, vòng đếm mở màn một nhà; ‹ quay về returnTo —
// màn đã mở mục này (Trang chủ hoặc Việc chờ), không về một màn người dùng chưa mở. Không biết nhà của mục (mục cũ thiếu house_id,
// chưa tải được Zone) thì không có nút
export function getReviewEditHref(
  review: Pick<ParameterReview, 'group' | 'zone_id'>,
  houseId: string | undefined,
  returnTo: string,
): Href | null {
  if (!houseId) return null
  const section = REVIEW_SECTIONS[review.group]
  if (!section) {
    return { pathname: '/(tabs)/farms/[houseId]', params: { houseId, returnTo } }
  }
  return {
    pathname: '/(tabs)/farms/[houseId]/settings',
    params: { houseId, section, zoneId: review.zone_id ?? '', edit: '1', returnTo },
  }
}

// Màn xử lý một việc trong hàng việc; mục duyệt và gợi ý hệ số xử lý ngay trên màn Việc chờ nên không có. houseId: nhà của việc
// (tra từ tên nhà trong farm), cần cho báo cáo và đề xuất luật thời tiết; returnTo: màn đã mở việc này, để ‹ quay về đúng đó
export function getQueueItemHref(
  kind: ExpertQueueKind,
  item: ExpertQueueItem,
  houseId: string | undefined,
  returnTo: string,
): Href | null {
  switch (kind) {
    case 'alert_verdict':
      return { pathname: '/alert/[alertId]', params: { alertId: item.id } }
    case 'disagreeing_day':
      return { pathname: '/health/[dayId]', params: { dayId: item.id } }
    case 'weather_proposal':
      // id của việc là id nhà
      return {
        pathname: '/(tabs)/farms/[houseId]/settings',
        params: { houseId: item.id, section: 'weather', returnTo },
      }
    case 'report_conclusion':
      // Mở thẳng trang chi tiết báo cáo để viết kết luận
      return { pathname: '/report-detail/[reportId]', params: { reportId: item.id } }
    case 'season_conclusion':
      // id của việc là id chu kỳ thu; màn Thu hoạch tự tìm nhà của chu kỳ
      return { pathname: '/harvests', params: { cycleId: item.id } }
    case 'profile_draft':
      // Mở thẳng hồ sơ bản nháp đó, danh sách lọc sẵn bản nháp
      return { pathname: '/profiles', params: { profileId: item.id, status: 'DRAFT' } }
    case 'recommendation_rule':
      return { pathname: '/recommendation-rules', params: { ruleId: item.id } }
    default:
      return null
  }
}
