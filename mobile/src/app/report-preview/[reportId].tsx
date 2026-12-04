import { useLocalSearchParams } from 'expo-router'
import { HealthReportPreview } from '@/components/analytics/HealthReportPreview'
import { useLanguage } from '@/hooks/i18n/useLanguage'

/** Xem trước báo cáo sức khỏe trước khi xuất PDF (user, 01/12/2026): mở sau khi chọn ngày ở "Tạo báo cáo" hoặc từ nút PDF của một
 * báo cáo trong tab Báo cáo; ‹ và [Huỷ] về màn đã mở (returnTo) */
export default function ReportPreviewScreen() {
  const language = useLanguage()
  const { reportId } = useLocalSearchParams<{ reportId: string }>()
  return <HealthReportPreview key={language} reportId={reportId} />
}
