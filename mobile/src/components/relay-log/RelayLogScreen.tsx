import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { RelayHourlyChart } from '@/components/charts/RelayHourlyChart'
import { AppHeader } from '@/components/layout/AppHeader'
import { RelayLogRow } from '@/components/relay-log/RelayLogRow'
import { SwitchingReviewCard } from '@/components/relay-log/SwitchingReviewCard'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { relayLogQuery, useRelayLog } from '@/hooks/analytics/useRelayLog'
import { relayLogHourlyQuery, useRelayLogHourly } from '@/hooks/analytics/useRelayLogHourly'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { formatVietnamDayMonthOf, formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getRelayLabel } from '@/utils/label.utils'
import { getDayRange, getHourBars, getProposalsTarget, getRelayLogDates } from '@/utils/relayLog.utils'

const CHART_HEIGHT = 160
const SKELETON_HEIGHT = 160
const LEGEND_DOT_SIZE = 8
type ChartRelay = 'misting' | 'ventilation'
const CHART_RELAYS: readonly ChartRelay[] = ['misting', 'ventilation']

interface RelayLogScreenProps {
  zoneId: string
  zoneName?: string
  // Ngày mở sẵn (YYYY-MM-DD giờ Việt Nam), ví dụ từ thông báo rà soát; không có hoặc quá 7 ngày thì hôm nay
  initialDate?: string
}

/** Nhật ký relay của một Zone (ENV-FR-031, ANALYTICS-FR-018, 019), như tab Nhật ký relay ở trang Zone của web: chip 7 ngày, thẻ rà
 * soát đóng cắt của ngày, số lần đóng cắt mỗi giờ của phun sương hay quạt so với hạn mức, rồi từng lần đổi mới nhất trước kèm
 * nguyên nhân và số đo lúc đổi. Chỉ đọc: hệ số sửa ở Cài đặt nhà, đề xuất hệ số duyệt ở Hoạt động chuyên gia */
export function RelayLogScreen({ zoneId, zoneName, initialDate }: RelayLogScreenProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  // Kỹ thuật viên chỉ xem rà soát, không có trang đề xuất hệ số nên không có nút mở
  const proposalsTarget = getProposalsTarget(user)
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const { width } = useWindowDimensions()
  const dates = getRelayLogDates()
  // Ngày chọn và khoảng gửi API, tính một lần lúc chọn để khoá truy vấn không đổi sau mỗi lần vẽ (hôm nay tính tới lúc chọn; kéo
  // xuống để lấy tới bây giờ)
  const [selection, setSelection] = useState(() => {
    const date = initialDate && dates.includes(initialDate) ? initialDate : dates[0]
    return { date, range: getDayRange(date) }
  })
  const { date, range } = selection
  const selectDate = (nextDate: string) => setSelection({ date: nextDate, range: getDayRange(nextDate) })
  const [chartRelay, setChartRelay] = useState<ChartRelay>('misting')
  const queryClient = useQueryClient()
  const [isRefreshing, setRefreshing] = useState(false)
  const hourly = useRelayLogHourly(zoneId, range.from, range.to)
  const log = useRelayLog(zoneId, range.from, range.to)
  const changes = log.data?.pages.flatMap(page => page.items) ?? []
  const total = log.data?.pages[0]?.total ?? 0
  const chartWidth = width - Spacing.lg * 4

  // Ngày đã qua: khoảng không đổi nên tải lại đúng khoá đang xem. Hôm nay: khoảng kéo tới bây giờ là khoá mới, tải xong rồi mới
  // chuyển sang để vòng quay chỉ tắt khi số liệu mới đã có; khoá cũ không còn ai xem, cache tự bỏ khi hết hạn
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const nextRange = getDayRange(date)
      const review = queryClient.invalidateQueries({ queryKey: ['analytics', 'switching-review', zoneId, date] })
      if (nextRange.to === range.to) {
        await Promise.all([review, hourly.refetch(), log.refetch()])
      } else {
        await Promise.all([
          review,
          queryClient.prefetchQuery(relayLogHourlyQuery(zoneId, nextRange.from, nextRange.to)),
          queryClient.prefetchInfiniteQuery(relayLogQuery(zoneId, nextRange.from, nextRange.to)),
        ])
        setSelection({ date, range: nextRange })
      }
    } finally {
      setRefreshing(false)
    }
  }

  const renderHourly = () => {
    if (hourly.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (hourly.isError || !hourly.data) {
      return (
        <EmptyState message={t('Không tải được số lần đóng cắt')} actionLabel={t('Thử lại')} onAction={() => hourly.refetch()} />
      )
    }
    const bars = getHourBars(hourly.data.hours, chartRelay, date)
    const autoTotal = bars.reduce((sum, bar) => sum + bar.auto, 0)
    const budget = hourly.data.budget_per_day[chartRelay]
    return (
      <>
        <Text variant="small" color={autoTotal > budget ? palette.alert : palette.textSecondary}>
          {t('{count} lần tự động trong ngày · hạn mức {budget} lần', { count: autoTotal, budget })}
        </Text>
        <RelayHourlyChart width={chartWidth} height={CHART_HEIGHT} bars={bars} />
        <View style={styles.legend}>
          {[
            { label: t('Tự động'), color: palette.text },
            { label: t('Điều khiển tay'), color: palette.textSecondary },
            { label: t('Bị ép (an toàn, khoá phun)'), color: palette.alert },
          ].map(item => (
            <View key={item.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: item.color }]} />
              <Text variant="small" color={palette.textSecondary}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
        {hourly.data.offline.map(span => (
          <Text key={`${span.device_id ?? ''}-${span.from}`} variant="small" color={palette.alert}>
            {t('Bộ điều khiển {device} mất kết nối {from}–{to}', {
              device: span.device_id ?? '_',
              from: formatVietnamTime(span.from),
              to: span.to ? formatVietnamTime(span.to) : t('nay'),
            })}
          </Text>
        ))}
      </>
    )
  }

  const renderChanges = () => {
    if (log.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (log.isError) {
      return <EmptyState message={t('Không tải được nhật ký relay')} actionLabel={t('Thử lại')} onAction={() => log.refetch()} />
    }
    if (changes.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Ngày này relay không đổi lần nào.')}
        </Text>
      )
    }
    return (
      <>
        {changes.map((change, index) => (
          <RelayLogRow key={change._id} change={change} hasDivider={index < changes.length - 1} />
        ))}
        {log.hasNextPage && (
          <Button
            label={t('Tải thêm')}
            variant="outline"
            size="sm"
            onPress={() => log.fetchNextPage()}
            loading={log.isFetchingNextPage}
          />
        )}
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={zoneName ? t('Nhật ký relay · {zone}', { zone: zoneName }) : t('Nhật ký relay')} onBack={goBack} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={palette.textSecondary}
              colors={[palette.text]}
            />
          }
        >
          <ChoiceChips
            options={dates.map((value, index) => ({
              id: value,
              label: index === 0 ? t('Hôm nay') : formatVietnamDayMonthOf(`${value}T12:00:00+07:00`),
            }))}
            selectedId={date}
            onSelect={selectDate}
            isFullBleed
            accessibilityLabel={t('Ngày')}
          />
          <SwitchingReviewCard
            zoneId={zoneId}
            date={date}
            onOpenProposals={proposalsTarget ? () => router.push(proposalsTarget) : undefined}
          />
          <Card style={styles.card}>
            <Text variant="body" weight="semiBold">
              {t('Số lần đóng cắt theo giờ')}
            </Text>
            <ChoiceChips
              options={CHART_RELAYS.map(relay => ({ id: relay, label: getRelayLabel(relay) }))}
              selectedId={chartRelay}
              onSelect={setChartRelay}
              placement="card"
              accessibilityLabel={t('Relay')}
            />
            {renderHourly()}
          </Card>
          <Card style={styles.card}>
            <Text variant="body" weight="semiBold">
              {total > 0 ? t('Các lần đổi ({count})', { count: total }) : t('Các lần đổi')}
            </Text>
            {renderChanges()}
          </Card>
        </ScrollView>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  card: { gap: Spacing.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  legendDot: { width: LEGEND_DOT_SIZE, height: LEGEND_DOT_SIZE, borderRadius: Radius.full },
})
