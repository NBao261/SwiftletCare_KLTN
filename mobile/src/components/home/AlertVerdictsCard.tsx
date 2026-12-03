import { router } from 'expo-router'
import { ShieldCheckIcon } from 'phosphor-react-native'
import { HomeLinkCard } from '@/components/home/HomeLinkCard'
import { useInferredAlertCount } from '@/hooks/alert/useInferredAlertCount'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { t } from '@/utils/i18n.utils'

// Mục "Kiểm chứng cảnh báo" ở Trang chủ của chủ trại (MF-04, EXPERT-FR-003), cùng bố cục với hai mục Sức khoẻ và báo cáo, Thu hoạch:
// số cảnh báo suy luận chờ kiểm chứng ở trang trại đang xem; chạm mở màn Kiểm chứng cảnh báo như trang cùng tên của web
export function AlertVerdictsCard() {
  const farm = useCurrentFarm().farm
  const pendingQuery = useInferredAlertCount({ farmId: farm?._id, verdict: 'pending' }, true)
  const pending = pendingQuery.data
  const summary =
    pending === undefined
      ? t('Cảnh báo suy luận: sự cố thật hay báo động giả')
      : pending > 0
        ? t('{farm} · {n} cảnh báo suy luận chờ kiểm chứng', { farm: farm?.name ?? '_', n: pending })
        : t('{farm} · không có cảnh báo nào chờ kiểm chứng', { farm: farm?.name ?? '_' })

  return (
    <HomeLinkCard
      icon={ShieldCheckIcon}
      title={t('Kiểm chứng cảnh báo')}
      summary={summary}
      onPress={() => router.push('/alert-verdicts')}
      accessibilityHint={t('Mở màn kiểm chứng cảnh báo')}
    />
  )
}
