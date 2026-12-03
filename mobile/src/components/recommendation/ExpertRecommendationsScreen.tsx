import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CaretRightIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { RecommendationRow } from '@/components/recommendation/RecommendationRow'
import { RecommendationSheet } from '@/components/recommendation/RecommendationSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useRecommendations } from '@/hooks/recommendation/useRecommendations'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useAuthStore } from '@/stores/authStore'
import type { Recommendation, RecommendationStatus } from '@/types'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Bộ lọc: mỗi chip một trạng thái, vì GET /recommendations nhận một status và danh sách phân trang ở server
type RecommendationFilter = 'open' | 'accepted' | 'measured' | 'rejected' | 'expired'
const FILTER_STATUSES: Record<RecommendationFilter, RecommendationStatus> = {
  open: 'OPEN',
  accepted: 'ACCEPTED',
  measured: 'MEASURED',
  rejected: 'REJECTED',
  expired: 'EXPIRED',
}
const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 72

/** Khuyến nghị của chuyên gia (MF-08, EXPERT-FR-017…019), màn riêng theo nghiệp vụ: chuyên gia chỉ xem khuyến nghị do luật của mình
 * mở ra và kết quả chủ trại quyết định, rồi sửa luật ở "Luật khuyến nghị". Xem theo một farm (thuộc từ 2 farm thì đổi ở tiêu đề).
 * Chủ trại và kỹ thuật viên dùng màn của route (app/recommendations) */
export function ExpertRecommendationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewRecommendations')
  const [filter, setFilter] = useState<RecommendationFilter>('open')
  const [selected, setSelected] = useState<Recommendation | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const { houseById } = useZoneDirectory()
  // Farm đang xem: chọn trên màn → farm truyền từ khối ở Trang chủ → farm đang xem ở tab Trang trại → farm đầu tiên
  const params = useLocalSearchParams<{ farmId?: string }>()
  const [pickedFarmId, setPickedFarmId] = useState<string | undefined>(params.farmId)
  const { rememberFarm } = useRememberFarmChoice()
  const [isFarmSheetOpen, setFarmSheetOpen] = useState(false)
  const farmQuery = useCurrentFarm(pickedFarmId)
  const farm = farmQuery.farm
  const recommendationsQuery = useRecommendations({ farmId: farm?._id }, FILTER_STATUSES[filter], canView)
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(recommendationsQuery, canView)
  const recommendations = recommendationsQuery.data?.pages.flatMap(page => page.data) ?? []

  if (!canView) return <Redirect href="/(tabs)/home" />

  const houseNameOf = (recommendation: Recommendation) => houseById.get(recommendation.house_id)?.name ?? '_'

  // Chưa có farm thì query khuyến nghị đang tắt (refetch() bỏ qua enabled, gọi farmId rỗng sẽ nhận 422), nên thử lại danh sách farm
  const retry = () => (farm ? recommendationsQuery.refetch() : farmQuery.refetch())

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await retry()
    } finally {
      setRefreshing(false)
    }
  }

  const renderList = () => {
    if (recommendationsQuery.isLoading || farmQuery.isLoading) {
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
    if (recommendationsQuery.isError || farmQuery.isError) {
      return <EmptyState message={t('Không tải được khuyến nghị')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (recommendations.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'open' ? t('Không có khuyến nghị nào chờ quyết định') : t('Chưa có khuyến nghị nào')}
        </Text>
      )
    }
    return recommendations.map((recommendation, index) => (
      <RecommendationRow
        key={recommendation._id}
        recommendation={recommendation}
        houseName={houseNameOf(recommendation)}
        hasDivider={index < recommendations.length - 1}
        canDecide={false}
        onPress={() => {
          setSelected(recommendation)
        }}
      />
    ))
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        {/* Thuộc từ 2 farm thì tiêu đề kèm tên farm và bấm để đổi farm */}
        {/* Tên màn ở trên, tên farm ở dưới; thuộc từ 2 farm thì chạm để đổi farm */}
        <AppHeader
          onBack={goBack}
          leading={
            <HeaderPicker
              title={t('Khuyến nghị')}
              subtitle={farm?.name}
              onPress={farmQuery.hasMultipleFarms ? () => setFarmSheetOpen(true) : undefined}
              accessibilityLabel={farm ? t('{title}, {farm}', { title: t('Khuyến nghị'), farm: farm.name }) : t('Khuyến nghị')}
            />
          }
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
          <ChoiceChips
            isFullBleed
            options={[
              { id: 'open', label: t('Chờ quyết định') },
              { id: 'accepted', label: t('Đã chấp nhận') },
              { id: 'measured', label: t('Đã đo hiệu quả') },
              { id: 'rejected', label: t('Đã từ chối') },
              { id: 'expired', label: t('Hết hạn') },
            ]}
            selectedId={filter}
            onSelect={setFilter}
            accessibilityLabel={t('Lọc khuyến nghị')}
          />
          <Card>{renderList()}</Card>
          {canPerform(user, 'viewRecommendationRules') && farm && (
            <Button
              label={t('Luật khuyến nghị')}
              variant="secondary"
              trailingIcon={CaretRightIcon}
              onPress={() => router.push({ pathname: '/recommendation-rules', params: { farmId: farm._id } })}
            />
          )}
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Khuyến nghị mở khi luật của chuyên gia thoả trên dữ liệu của nhà. Chấp nhận thì hệ thống mở phiếu công việc hoặc đổi tham số mọi khu vực của nhà, và đo hiệu quả sau 7 ngày. Khuyến nghị chờ quá 7 ngày thì hết hạn.',
            )}
          </Text>
        </ScrollView>
      </View>
      <RecommendationSheet
        recommendation={selected}
        houseName={selected ? houseNameOf(selected) : '_'}
        canDecide={false}
        isAccepting={false}
        onAccept={() => undefined}
        onReject={() => undefined}
        onOpenWorkOrder={workOrderId => {
          setSelected(null)
          router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
        }}
        onClose={() => setSelected(null)}
      />
      <OptionSheet
        visible={isFarmSheetOpen}
        title={t('Chọn trang trại')}
        options={farmQuery.farms.map(item => ({ id: item._id, label: item.name }))}
        selectedId={farm?._id}
        onSelect={farmId => {
          setFarmSheetOpen(false)
          setPickedFarmId(farmId)
          rememberFarm(farmId)
        }}
        onClose={() => setFarmSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
