import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { TechnicianOverrideHistoryCard } from '@/components/analytics/TechnicianOverrideHistoryCard'
import { TechnicianBirdTrendCard } from '@/components/analytics/TechnicianBirdTrendCard'
import { RetryLine } from '@/components/common/RetryLine'
import { TechnicianHouseYieldRow } from '@/components/farm/TechnicianHouseYieldRow'
import { TechnicianHealthDayCard } from '@/components/health/TechnicianHealthDayCard'
import { HomeSection } from '@/components/home/HomeSection'
import { RecommendationRow } from '@/components/recommendation/RecommendationRow'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useAutonomies } from '@/hooks/analytics/useAutonomies'
import { useScopedRecommendations } from '@/hooks/recommendation/useScopedRecommendations'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House, Zone } from '@/types'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

// Số khuyến nghị đang mở hiện ngay trong tab; nhiều hơn thì "Xem tất cả" mở màn Khuyến nghị lọc sẵn nhà
const VISIBLE_RECOMMENDATIONS = 3
// Cao bằng một dòng khuyến nghị lúc đang tải
const RECOMMENDATION_SKELETON_HEIGHT = 64

interface TechnicianHouseHistoryProps {
  house: House
  // Tầng đang chọn ở hàng lọc: lịch sử điều khiển tay là của tầng này
  zone: Zone | null
  zones: Zone[]
  // Ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
  today: string
  // Hàng tab tầng của màn nhà, đặt ngay trên mục điều khiển tay (mục duy nhất của tab đổi theo tầng)
  zoneTabs: ReactNode
}

/** Tab "Lịch sử" của màn nhà kỹ thuật viên — xem lại và đánh giá, không có biểu đồ môi trường (ANALYTICS-FR-001 không giao cho
 * thợ): trạng thái ngày và nút đánh giá ngày (MF-06, BR-31), đàn chim 7 ngày (ANALYTICS-FR-002), thời gian chạy tự động và lịch sử
 * điều khiển tay của tầng đang xem (ENV-FR-019, ANALYTICS-FR-011), khuyến nghị đang mở của nhà (chỉ xem), sản lượng tháng này
 * (chạm mở Thu hoạch để ghi lần thu). Màn riêng của kỹ thuật viên, ghép các khối dùng chung */
export function TechnicianHouseHistory({ house, zone, zones, today, zoneTabs }: TechnicianHouseHistoryProps) {
  const palette = usePalette()
  const autonomies = useAutonomies(zone ? [zone._id] : [], '24h')
  const autonomy = zone ? autonomies.byZone.get(zone._id) : undefined
  const recommendationsQuery = useScopedRecommendations({ houseId: house._id }, 'OPEN')
  const openRecommendations = recommendationsQuery.data?.pages.flatMap(page => page.data) ?? []
  const openRecommendationTotal = recommendationsQuery.data?.pages[0]?.meta?.total ?? openRecommendations.length
  const openRecommendationsScreen = () => router.push({ pathname: '/recommendations', params: { houseId: house._id } })

  const renderAutonomy = () => {
    if (autonomies.isLoading) return <Skeleton width="100%" height={RECOMMENDATION_SKELETON_HEIGHT} />
    if (autonomies.isError) return <RetryLine message={t('Không tải được')} onRetry={() => autonomies.refetch()} />
    const percent = autonomy?.auto_mode_pct
    return (
      <View style={styles.autonomy}>
        <Text variant="body" weight="semiBold">
          {t('Chạy tự động 24 giờ qua: {percent} %', {
            percent: percent === null || percent === undefined ? '_' : formatDecimal(percent, 1),
          })}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {autonomy
            ? t('{count} lần điều khiển tay · {minutes} phút', {
                count: formatDecimal(autonomy.override_count, 0),
                minutes: formatDecimal(autonomy.manual_minutes, 0),
              })
            : t('Chưa đủ dữ liệu')}
        </Text>
      </View>
    )
  }

  const renderRecommendations = () => {
    if (recommendationsQuery.isLoading) return <Skeleton width="100%" height={RECOMMENDATION_SKELETON_HEIGHT} />
    if (recommendationsQuery.isError) {
      return <RetryLine message={t('Không tải được')} onRetry={() => recommendationsQuery.refetch()} />
    }
    if (openRecommendations.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có khuyến nghị nào đang mở')}
        </Text>
      )
    }
    const visible = openRecommendations.slice(0, VISIBLE_RECOMMENDATIONS)
    return visible.map((recommendation, index) => (
      <RecommendationRow
        key={recommendation._id}
        recommendation={recommendation}
        houseName={house.name}
        hasDivider={index < visible.length - 1}
        // Chấp nhận hay từ chối là việc của chủ trại: kỹ thuật viên chỉ xem
        canDecide={false}
        onPress={openRecommendationsScreen}
      />
    ))
  }

  return (
    <>
      <TechnicianHealthDayCard houseId={house._id} />
      <TechnicianBirdTrendCard houseId={house._id} today={today} />
      {zone && (
        <HomeSection title={t('Điều khiển tay · {zone}', { zone: zone.name })}>
          {zoneTabs}
          <Card>{renderAutonomy()}</Card>
          <TechnicianOverrideHistoryCard
            zoneId={zone._id}
            onViewAll={() =>
              router.push({ pathname: '/override-history/[zoneId]', params: { zoneId: zone._id, zoneName: zone.name } })
            }
          />
        </HomeSection>
      )}
      <HomeSection
        title={t('Khuyến nghị của nhà')}
        actionLabel={openRecommendationTotal > VISIBLE_RECOMMENDATIONS ? t('Xem tất cả') : undefined}
        onAction={openRecommendationsScreen}
        hasChevron
      >
        <Card>{renderRecommendations()}</Card>
      </HomeSection>
      <HomeSection title={t('Thu hoạch')}>
        <TechnicianHouseYieldRow farmId={house.farm_id} houseId={house._id} zoneIds={zones.map(item => item._id)} />
      </HomeSection>
    </>
  )
}

const styles = StyleSheet.create({
  autonomy: { gap: Spacing.xs },
})
