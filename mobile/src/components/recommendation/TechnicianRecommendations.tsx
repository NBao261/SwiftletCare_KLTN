import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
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
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { type RecommendationScope, useScopedRecommendations } from '@/hooks/recommendation/useScopedRecommendations'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecommendationStatus } from '@/types'
import { t } from '@/utils/i18n.utils'

// Mỗi chip một trạng thái, vì GET /recommendations nhận một status và phân trang ở server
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
// Khoá phạm vi trong bảng chọn: "farm:<id>" (mọi nhà được giao của farm) hoặc "house:<id>"
const FARM_PREFIX = 'farm:'
const HOUSE_PREFIX = 'house:'

function toScope(scopeId: string): RecommendationScope {
  return scopeId.startsWith(HOUSE_PREFIX)
    ? { houseId: scopeId.slice(HOUSE_PREFIX.length) }
    : { farmId: scopeId.slice(FARM_PREFIX.length) }
}

/** Khuyến nghị của kỹ thuật viên (EXPERT-FR-017, MF-08), chỉ xem: mặc định mọi nhà được giao, đổi sang một nhà ở tiêu đề; chạm một
 * dòng xem luật, bằng chứng, việc đề xuất và kết quả đo. Chấp nhận hay từ chối là việc của chủ trại; khuyến nghị đã chấp nhận mà mở
 * phiếu công việc thì mở được phiếu đó. Màn riêng của kỹ thuật viên */
export function TechnicianRecommendations() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const params = useLocalSearchParams<{ houseId?: string; farmId?: string }>()
  const farmsQuery = useFarms()
  const housesQuery = useAllHouses()
  const farms = farmsQuery.data?.data ?? []
  const houses = housesQuery.houses
  const hasMultipleFarms = farms.length > 1
  // Phạm vi mở sẵn: nhà được truyền vào, rồi farm được truyền vào (thẻ khuyến nghị ở chuông mở farm có khuyến nghị đầu tiên)
  const initialScopeId = params.houseId
    ? `${HOUSE_PREFIX}${params.houseId}`
    : params.farmId
      ? `${FARM_PREFIX}${params.farmId}`
      : null
  const [pickedScopeId, setPickedScopeId] = useState<string | null>(initialScopeId)
  const [filter, setFilter] = useState<RecommendationFilter>('open')
  // Giữ id thay vì cả bản ghi: danh sách tải lại thì sheet hiện bản mới nhất
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const scopeId = pickedScopeId ?? (farms[0] ? `${FARM_PREFIX}${farms[0]._id}` : null)
  const recommendationsQuery = useScopedRecommendations(scopeId ? toScope(scopeId) : null, FILTER_STATUSES[filter])
  const recommendations = recommendationsQuery.data?.pages.flatMap(page => page.data) ?? []
  const selected = recommendations.find(recommendation => recommendation._id === selectedId) ?? null
  const houseById = new Map(houses.map(house => [house._id, house]))
  const farmNameById = new Map(farms.map(farm => [farm._id, farm.name]))

  // Bảng chọn: mọi nhà được giao (mỗi farm một dòng khi thuộc từ 2 farm), rồi từng nhà
  const scopeOptions = [
    ...farms.map(farm => ({
      id: `${FARM_PREFIX}${farm._id}`,
      label: hasMultipleFarms ? t('Mọi nhà · {farm}', { farm: farm.name }) : t('Mọi nhà được giao'),
    })),
    ...houses.map(house => ({
      id: `${HOUSE_PREFIX}${house._id}`,
      label: house.name,
      caption: hasMultipleFarms ? farmNameById.get(house.farm_id) : undefined,
    })),
  ]
  const scopeLabel = scopeOptions.find(option => option.id === scopeId)?.label ?? t('Khuyến nghị')
  const isLoading = farmsQuery.isLoading || housesQuery.isLoading || recommendationsQuery.isLoading
  const isError = farmsQuery.isError || housesQuery.isError || recommendationsQuery.isError

  const retry = () => (scopeId ? recommendationsQuery.refetch() : farmsQuery.refetch())

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await retry()
    } finally {
      setRefreshing(false)
    }
  }

  const renderList = () => {
    if (isLoading) {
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
    if (isError) return <EmptyState message={t('Không tải được khuyến nghị')} actionLabel={t('Thử lại')} onAction={retry} />
    if (!scopeId) return <EmptyState message={t('Bạn chưa được giao nhà nào')} />
    if (recommendations.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'open' ? t('Không có khuyến nghị nào đang mở') : t('Chưa có khuyến nghị nào')}
        </Text>
      )
    }
    return recommendations.map((recommendation, index) => (
      <RecommendationRow
        key={recommendation._id}
        recommendation={recommendation}
        houseName={houseById.get(recommendation.house_id)?.name ?? '_'}
        hasDivider={index < recommendations.length - 1}
        // Chấp nhận hay từ chối là việc của chủ trại: kỹ thuật viên chỉ xem
        canDecide={false}
        onPress={() => setSelectedId(recommendation._id)}
      />
    ))
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          onBack={goBack}
          leading={
            <HeaderPicker
              title={scopeLabel}
              caption={t('Khuyến nghị')}
              onPress={scopeOptions.length > 1 ? () => setScopeSheetOpen(true) : undefined}
              accessibilityLabel={t('{scope}, bấm để đổi nhà', { scope: scopeLabel })}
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
              { id: 'open', label: t('Đang mở') },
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
          {recommendationsQuery.hasNextPage && (
            <Button
              variant="link"
              label={t('Xem thêm')}
              onPress={() => recommendationsQuery.fetchNextPage()}
              loading={recommendationsQuery.isFetchingNextPage}
              style={styles.more}
            />
          )}
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Khuyến nghị mở khi luật của chuyên gia thoả trên dữ liệu của nhà. Chủ trại chấp nhận thì hệ thống mở phiếu công việc hoặc đổi tham số của nhà, rồi đo hiệu quả sau 7 ngày.',
            )}
          </Text>
        </ScrollView>
      </View>
      <RecommendationSheet
        recommendation={selected}
        houseName={selected ? (houseById.get(selected.house_id)?.name ?? '_') : '_'}
        canDecide={false}
        isAccepting={false}
        onAccept={() => undefined}
        onReject={() => undefined}
        onOpenWorkOrder={workOrderId => {
          setSelectedId(null)
          router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
        }}
        onClose={() => setSelectedId(null)}
      />
      <OptionSheet
        visible={isScopeSheetOpen}
        title={t('Chọn nhà')}
        options={scopeOptions}
        selectedId={scopeId ?? undefined}
        onSelect={id => {
          setScopeSheetOpen(false)
          setPickedScopeId(id)
        }}
        onClose={() => setScopeSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  more: { alignSelf: 'center' },
})
