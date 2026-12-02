import { useLocalSearchParams } from 'expo-router'
import { HealthReportDetailPage } from '@/components/analytics/HealthReportDetailPage'
import { useLanguage } from '@/hooks/i18n/useLanguage'

/** Chi tiết một báo cáo sức khỏe (user, 02/12/2026): mở từ dòng "Chưa kết luận" của trang Báo cáo, thông báo, thẻ báo cáo mới và việc
 * chờ chuyên gia; ‹ về màn đã mở */
export default function ReportDetailScreen() {
  const language = useLanguage()
  const { reportId } = useLocalSearchParams<{ reportId: string }>()
  return <HealthReportDetailPage key={language} reportId={reportId} />
}
