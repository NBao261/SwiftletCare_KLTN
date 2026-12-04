import { router } from 'expo-router'
import { ListChecksIcon } from 'phosphor-react-native'
import { HomeLinkCard } from '@/components/home/HomeLinkCard'
import { usePendingExpertReviewCount } from '@/hooks/expert-activity/usePendingExpertReviewCount'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { t } from '@/utils/i18n.utils'

// Mục "Quyết định chuyên gia" ở Trang chủ của chủ trại (EXPERT-FR-009, 010, 011), cùng bố cục với Sức khoẻ và báo cáo, Thu hoạch,
// Kiểm chứng cảnh báo: số mục của chủ trại còn chờ chuyên gia duyệt ở trang trại đang xem; chạm mở màn Quyết định chuyên gia như hai
// trang Lịch sử quyết định, Duyệt & đề xuất của web
export function ExpertDecisionsCard() {
  const farm = useCurrentFarm().farm
  const pending = usePendingExpertReviewCount(farm?._id ?? '').data?.total
  const summary =
    pending === undefined
      ? t('Lịch sử quyết định, thay đổi chờ chuyên gia duyệt')
      : pending > 0
        ? t('{farm} · {n} mục chờ chuyên gia duyệt', { farm: farm?.name ?? '_', n: pending })
        : t('{farm} · không có mục nào chờ chuyên gia duyệt', { farm: farm?.name ?? '_' })

  return (
    <HomeLinkCard
      icon={ListChecksIcon}
      title={t('Quyết định chuyên gia')}
      summary={summary}
      onPress={() => router.push('/expert-decisions')}
      accessibilityHint={t('Mở màn quyết định chuyên gia')}
    />
  )
}
