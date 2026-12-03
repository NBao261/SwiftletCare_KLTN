import { Redirect, useLocalSearchParams } from 'expo-router'
import { HealthReportDetailPage } from '@/components/analytics/HealthReportDetailPage'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

/** Chi tiết một báo cáo sức khỏe của chuyên gia (user, 02/12/2026): mở từ dòng "Chưa kết luận" của trang Báo cáo, thông báo, push và
 * việc chờ chuyên gia; ‹ về màn đã mở. Chủ trại và kỹ thuật viên có trang báo cáo riêng (health/report/[reportId]) nên được chuyển
 * sang đó, mỗi role một màn */
export default function ReportDetailScreen() {
  const language = useLanguage()
  const user = useAuthStore(state => state.user)
  const { reportId } = useLocalSearchParams<{ reportId: string }>()
  if (!canPerform(user, 'viewExpertQueue')) {
    return <Redirect href={{ pathname: '/health/report/[reportId]', params: { reportId } }} />
  }
  return <HealthReportDetailPage key={language} reportId={reportId} />
}
