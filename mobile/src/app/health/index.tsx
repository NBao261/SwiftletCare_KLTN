import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { DisagreementDayRow } from '@/components/health/DisagreementDayRow'
import { HealthEvaluationCard } from '@/components/health/HealthEvaluationCard'
import { HealthDayRow } from '@/components/health/HealthDayRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHealthDisagreements } from '@/hooks/health/useHealthDisagreements'
import { useHealthDays } from '@/hooks/health/useHealthDays'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useAuthStore } from '@/stores/authStore'
import { getVietnamDate } from '@/utils/date.utils'
import { getPendingRatingRange, shiftDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Bộ lọc: các ngày còn chờ chấm, 7 / 14 / 30 ngày gần nhất (backend nhận tối đa 31 ngày), hoặc ngày lệch
type DayFilter = 'pending' | '7' | '14' | '30' | 'disagreements'
// Khoảng xem ngày lệch, như web (DisagreementsSection: 7 / 14 / 30 / 90 ngày; backend nhận tới 366 ngày); mặc định 14 ngày như hàng
// việc chờ chuyên gia
type DisagreementRange = '7' | '14' | '30' | '90'
const DISAGREEMENT_RANGES: readonly DisagreementRange[] = ['7', '14', '30', '90']
const DEFAULT_DISAGREEMENT_RANGE: DisagreementRange = '14'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 56

/** Trạng thái ngày của một nhà (ANALYTICS-FR-012, MF-06): các ngày, luôn kèm trạng thái kể cả ngày chờ chấm (BR-31). Chuyên
 * gia, hoặc chủ trại khi farm chưa có chuyên gia (BR-22), có thêm "Ngày lệch": ngày người chấm khác hệ thống trong 7 / 14 / 30 / 90
 * ngày, thẻ độ khớp với người chấm (ANALYTICS-FR-014) và nút chỉnh mức chỉ số của nhà (EXPERT-FR-022) */
export default function HealthDaysScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ houseId?: string }>()
  const allHouses = useAllHouses()
  const pendingDays = usePendingHealthDays()
  const { lastHouseId } = useRememberFarmChoice()
  const [filter, setFilter] = useState<DayFilter>('7')
  const [disagreementRange, setDisagreementRange] = useState<DisagreementRange>(DEFAULT_DISAGREEMENT_RANGE)
  const [isRefreshing, setRefreshing] = useState(false)
  const user = useAuthStore(state => state.user)
  // Màn của đúng một nhà (user, 03/12/2026): mở từ thẻ "Trạng thái ngày" bên trong nhà nên chỉ xem nhà đó, không đổi sang nhà khác.
  // Link cũ thiếu houseId thì lấy nhà chọn lần cuối → nhà đầu tiên còn ngày chờ chấm → nhà đầu tiên
  const house =
    allHouses.houses.find(item => item._id === (params.houseId ?? lastHouseId)) ??
    allHouses.houses.find(item => pendingDays.data.some(day => day.house_id === item._id)) ??
    allHouses.houses[0] ??
    null
  const hasExpert = useFarmHasExpert(house?.farm_id ?? '')
  const canReviewDisagreements = canPerform(user, 'reviewDisagreements', { farmHasExpert: hasExpert })
  const isDisagreements = filter === 'disagreements' && canReviewDisagreements
  const today = getVietnamDate()
  const dayCount = filter === 'disagreements' ? Number(disagreementRange) : Number(filter)
  const range = filter === 'pending' ? getPendingRatingRange() : { from: shiftDate(today, 1 - dayCount), to: today }
  const daysQuery = useHealthDays(house?._id ?? '', range.from, range.to, filter === 'pending' ? 'PENDING' : undefined)
  const days = daysQuery.data ?? []
  const disagreementsQuery = useHealthDisagreements(house?._id ?? '', range.from, range.to, isDisagreements)
  const activeQuery = isDisagreements ? disagreementsQuery : daysQuery

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await activeQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  // Các ngày lệch kèm nút mở thẳng mục mức chỉ số trong Cài đặt nhà
  const renderDisagreements = () => {
    const disagreementDays = disagreementsQuery.data ?? []
    if (disagreementDays.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có ngày nào người chấm khác hệ thống trong {days} ngày qua', { days: dayCount })}
        </Text>
      )
    }
    return disagreementDays.map((day, index) => (
      <DisagreementDayRow key={day.day_id} day={day} hasDivider={index < disagreementDays.length - 1} />
    ))
  }

  const renderList = () => {
    if (activeQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (activeQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => activeQuery.refetch()} />
    }
    if (isDisagreements) return renderDisagreements()
    if (days.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'pending' ? t('Không có ngày nào chờ bạn đánh giá') : t('Chưa có trạng thái ngày trong khoảng này')}
        </Text>
      )
    }
    return days.map((day, index) => (
      <HealthDayRow
        key={day._id}
        day={day}
        hasDivider={index < days.length - 1}
        onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      />
    ))
  }

  const renderBody = () => {
    if (allHouses.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 3} />
    if (allHouses.isError) return <EmptyState message={t('Không tải được')} />
    if (!house) return <EmptyState message={t('Chưa có nhà yến')} />
    return (
      <>
        <ChoiceChips
          isFullBleed
          options={[
            { id: 'pending', label: t('Cần đánh giá') },
            { id: '7', label: t('7 ngày') },
            { id: '14', label: t('14 ngày') },
            { id: '30', label: t('30 ngày') },
            ...(canReviewDisagreements ? [{ id: 'disagreements' as const, label: t('Ngày lệch') }] : []),
          ]}
          selectedId={filter}
          onSelect={setFilter}
          accessibilityLabel={t('Lọc các ngày')}
        />
        {isDisagreements && (
          <>
            <ChoiceChips
              isFullBleed
              options={DISAGREEMENT_RANGES.map(value => ({ id: value, label: t('{days} ngày', { days: value }) }))}
              selectedId={disagreementRange}
              onSelect={setDisagreementRange}
              accessibilityLabel={t('Chọn khoảng xem ngày lệch')}
            />
            {canPerform(user, 'viewHealthEvaluation') && (
              <HealthEvaluationCard houseId={house._id} from={range.from} to={range.to} />
            )}
          </>
        )}
        <Card>{renderList()}</Card>
        {isDisagreements && (
          <Button
            label={t('Chỉnh mức chỉ số của nhà')}
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/(tabs)/farms/[houseId]/settings',
                params: { houseId: house._id, section: 'health-levels', edit: '1' },
              })
            }
          />
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Mỗi ngày hệ thống tính trạng thái của nhà từ môi trường, không khí, đàn chim và tiếng ồn. Bạn xem trạng thái rồi xác nhận hoặc sửa theo quan sát tại nhà yến. Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.',
          )}
        </Text>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={() => router.back()}
        // Tiêu đề cố định, tên nhà ở dòng nhỏ bên dưới; không có bảng chọn nhà
        leading={<HeaderPicker title={t('Trạng thái ngày')} subtitle={house?.name} accessibilityLabel={t('Trạng thái ngày')} />}
      />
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
})
