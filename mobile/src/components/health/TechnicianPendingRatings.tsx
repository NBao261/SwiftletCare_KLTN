import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { getPendingRatingRange, groupPendingDaysByHouse } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { pickNextPendingDay } from '@/utils/technicianRating.utils'

// Qua ngày mới thì khoảng chờ chấm đổi: cập nhật mỗi phút
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_ROW_HEIGHT = 72
const SKELETON_ROW_COUNT = 3

/** Đánh giá ngày của kỹ thuật viên (ô "Ngày chờ đánh giá" ở Trang chủ): các ngày chờ chấm của nhà được giao, chia theo nhà, mới
 * nhất trước (BR-31, Report 3 4.2.14). Nút "Bắt đầu chấm" mở ngày cũ nhất (hết hạn trước); chấm xong màn ngày có nút sang ngày kế
 * tiếp. Không có cảnh báo chờ phán quyết hay việc chờ chuyên gia (không phải việc của thợ). Màn riêng của kỹ thuật viên */
export function TechnicianPendingRatings() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const pendingDays = usePendingHealthDays()
  const [isRefreshing, setRefreshing] = useState(false)
  const range = getPendingRatingRange(now)
  const dayGroups = groupPendingDaysByHouse(pendingDays.data, range.from, range.to)
  const oldestDay = pickNextPendingDay(pendingDays.data, '', null)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openDay = (dayId: string) => router.push({ pathname: '/health/[dayId]', params: { dayId } })

  const renderBody = () => {
    if (pendingDays.isLoading) {
      return Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
        <Skeleton key={index} width="100%" height={SKELETON_ROW_HEIGHT} radius={Radius.md} delayMs={index * 75} />
      ))
    }
    if (pendingDays.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (dayGroups.length === 0) return <EmptyState message={t('Không có ngày nào chờ bạn đánh giá')} />
    return (
      <>
        <Card style={styles.startCard}>
          <Text variant="body" weight="semiBold" color={palette.alert}>
            {t('Còn {count} ngày chờ bạn đánh giá', { count: pendingDays.data.length })}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {t('Chấm theo những gì bạn thấy tại nhà yến. Mỗi ngày chấm được trong 7 ngày, ngày cũ hết hạn trước.')}
          </Text>
          {oldestDay && <Button label={t('Bắt đầu chấm')} size="md" onPress={() => openDay(oldestDay._id)} />}
        </Card>
        {/* Mỗi nhà một khung: tên nhà và số ngày chờ ở đầu, ngày mới nhất trước */}
        {dayGroups.map(group => (
          <Card key={group.houseId} style={styles.groupCard}>
            <Text variant="body" weight="semiBold">
              {t('{house} · {count} ngày chờ', { house: group.houseName, count: group.days.length })}
            </Text>
            {group.days.map((day, index) => (
              <HealthDayRow key={day._id} day={day} hasDivider={index < group.days.length - 1} onPress={() => openDay(day._id)} />
            ))}
          </Card>
        ))}
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Đánh giá ngày')} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  startCard: { gap: Spacing.sm },
  groupCard: { gap: Spacing.xs },
})
