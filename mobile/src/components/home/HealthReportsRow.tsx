import { router } from 'expo-router'
import { HeartbeatIcon } from 'phosphor-react-native'
import { HomeLinkRow } from '@/components/home/HomeLinkRow'
import { useFarmHouseScope } from '@/hooks/farm/useFarmHouseScope'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { getVietnamDate } from '@/utils/date.utils'
import { formatHealthDate, getHealthStatusLabel, shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'

// 7 ngày gần nhất: cùng khoảng (và cùng cache) với bộ lọc mặc định của tab Trạng thái ngày trên màn chi tiết
const RECENT_DAYS = 7

// Dòng "Sức khoẻ và báo cáo" của khung Theo dõi ở Trang chủ (MF-06): tóm tắt trạng thái ngày gần nhất của nhà đang chọn ở hàng lọc Trang trại · Nhà
// (nhớ chung với tab Trang trại); chạm mở màn /health — trạng thái ngày, báo cáo, ngày lệch, đổi trang trại / nhà ở đó
export function HealthReportsRow() {
  const scope = useFarmHouseScope()
  const today = getVietnamDate()
  const daysQuery = useHealthDays({ houseId: scope.house?._id }, shiftDate(today, 1 - RECENT_DAYS), today)
  // Danh sách mới nhất trước
  const latestDay = daysQuery.data?.[0]
  const house = scope.house
  // Chưa có nhà hoặc chưa tải được ngày nào: câu chung, mục vẫn mở được màn chi tiết
  const summary = !house
    ? t('Trạng thái ngày, báo cáo và ngày lệch của nhà yến')
    : latestDay
      ? t('{house} · {date}: {status}', {
          house: house.name,
          date: formatHealthDate(latestDay.date),
          status: getHealthStatusLabel(latestDay.current_status),
        })
      : daysQuery.isSuccess
        ? t('{house} · chưa có trạng thái ngày trong 7 ngày qua', { house: house.name })
        : house.name

  return (
    <HomeLinkRow
      icon={HeartbeatIcon}
      title={t('Sức khoẻ và báo cáo')}
      summary={summary}
      onPress={() => router.push('/health')}
      accessibilityHint={t('Mở màn sức khoẻ và báo cáo')}
    />
  )
}
