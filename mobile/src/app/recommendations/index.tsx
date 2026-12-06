import { useEffect, useRef, useState } from 'react'
import { Alert as NativeAlert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { ExpertRecommendationsScreen } from '@/components/recommendation/ExpertRecommendationsScreen'
import { TechnicianRecommendations } from '@/components/recommendation/TechnicianRecommendations'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { RecommendationRow } from '@/components/recommendation/RecommendationRow'
import { RecommendationSheet } from '@/components/recommendation/RecommendationSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useAcceptRecommendation } from '@/hooks/recommendation/useAcceptRecommendation'
import { useRecommendation } from '@/hooks/recommendation/useRecommendation'
import { useRecommendationCount } from '@/hooks/recommendation/useRecommendationCount'
import { useRecommendations } from '@/hooks/recommendation/useRecommendations'
import { useRejectRecommendation } from '@/hooks/recommendation/useRejectRecommendation'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { Recommendation } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getRecommendationStatusLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import {
  RECOMMENDATION_STATUS_FILTERS,
  describeRecommendationAction,
  getRecommendationAction,
  getRecommendationStatusQuery,
  type RecommendationStatusFilter,
} from '@/utils/recommendation.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 120

// Câu lỗi khi quyết định: 409 là khuyến nghị vừa hết hạn hoặc đã được quyết định (danh sách đã tải lại)
function getDecisionErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    409: t('Khuyến nghị này đã được quyết định hoặc đã hết hạn. Danh sách vừa được tải lại.'),
    400: t('Nhà chưa có khu vực, hoặc giá trị mới không hợp với ngưỡng hiện tại của một khu vực'),
  })
}

/** Khuyến nghị (MF-08, EXPERT-FR-017…019), như trang Khuyến nghị của web: hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà), tab Chờ quyết
 * định (kèm số, với chủ trại) · Đã chấp nhận · Đã đo hiệu quả · Đã từ chối · Hết hạn · Tất cả. Chủ trại chấp nhận (mở phiếu công việc
 * hoặc đổi tham số mọi Zone của nhà) hoặc từ chối kèm lý do; chuyên gia chỉ xem. Khuyến nghị đang mở hết hạn sau 7 ngày. Màn riêng ở
 * stack gốc, mở từ khối "Khuyến nghị" ở Trang chủ (farmId: farm đầu tiên còn khuyến nghị mở) */
function RecommendationsOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const showToast = toast.show
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewRecommendations')
  const canDecide = canPerform(user, 'decideRecommendation')
  // houseId: lọc sẵn nhà; recommendationId: mở thẳng một khuyến nghị (từ tab Việc & cảnh báo của màn nhà, user 05/12/2026)
  const params = useLocalSearchParams<{ farmId?: string; houseId?: string; recommendationId?: string }>()
  // Farm đang xem: chọn trên màn → farm truyền từ khối ở Trang chủ → farm đang xem ở tab Trang trại → farm đầu tiên
  const [pickedFarmId, setPickedFarmId] = useState<string | undefined>(params.farmId)
  const { rememberFarm } = useRememberFarmChoice()
  const farmQuery = useCurrentFarm(pickedFarmId)
  const farm = farmQuery.farm
  const houses = useOrderedHouses(farm?._id ?? '').houses
  // Nhà đang lọc; null là tất cả nhà của trang trại (như web)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(params.houseId || null)
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  // Mặc định chỉ hiện khuyến nghị chờ quyết định, như web
  const [statusFilter, setStatusFilter] = useState<RecommendationStatusFilter>('OPEN')
  const [selected, setSelected] = useState<Recommendation | null>(null)
  // Khuyến nghị được yêu cầu mở qua tham số: tải theo id, hiện trong sheet tới khi người dùng đóng (đóng thì bỏ tham số)
  const requestedQuery = useRecommendation(params.recommendationId || undefined)
  const shownRecommendation = selected ?? (params.recommendationId ? (requestedQuery.data ?? null) : null)
  const reportedMissingId = useRef<string | null>(null)
  // Sheet nhập lý do từ chối: key mới mỗi lần mở để ô nhập trống
  const [rejectTarget, setRejectTarget] = useState<{ recommendation: Recommendation; key: number } | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = house ? { houseId: house._id } : { farmId: farm?._id }
  const recommendationsQuery = useRecommendations(scope, getRecommendationStatusQuery(statusFilter), canView)
  // Số khuyến nghị chờ quyết định ghi trên tab đầu, theo đúng phạm vi đang lọc (chủ trại quyết định)
  const openCount = useRecommendationCount(scope, 'OPEN', canView && canDecide)
  const acceptRecommendation = useAcceptRecommendation()
  const rejectRecommendation = useRejectRecommendation()
  const recommendations = recommendationsQuery.data?.pages.flatMap(page => page.data) ?? []
  const houseNameById = new Map(houses.map(item => [item._id, item.name]))

  // Khuyến nghị không còn hoặc không có quyền: báo một lần rồi bỏ tham số (mỗi id chỉ báo một lần)
  const missingId = requestedQuery.isError ? params.recommendationId : undefined
  useEffect(() => {
    if (!missingId || reportedMissingId.current === missingId) return
    reportedMissingId.current = missingId
    showToast(t('Không tìm thấy khuyến nghị này'))
    router.setParams({ recommendationId: '' })
  }, [missingId, showToast])

  // Đóng sheet: bỏ cả tham số recommendationId để sheet không tự mở lại
  const closeSheet = () => {
    setSelected(null)
    if (params.recommendationId) router.setParams({ recommendationId: '' })
  }

  if (!canView) return <Redirect href="/(tabs)/home" />

  const houseNameOf = (recommendation: Recommendation) => houseNameById.get(recommendation.house_id) ?? '_'

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  // Chấp nhận: hỏi lại, nói rõ việc hệ thống sẽ làm
  const accept = () => {
    if (!shownRecommendation) return
    const target = shownRecommendation
    NativeAlert.alert(t('Chấp nhận khuyến nghị?'), describeRecommendationAction(getRecommendationAction(target)), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Chấp nhận'),
        onPress: () =>
          acceptRecommendation.mutate(target._id, {
            onSuccess: () => {
              closeSheet()
              toast.show(
                getRecommendationAction(target)?.type === 'WORK_ORDER'
                  ? t('Đã chấp nhận, đã mở phiếu công việc')
                  : t('Đã chấp nhận, tham số của nhà đã được đổi'),
              )
            },
          }),
      },
    ])
  }

  // Từ chối: đóng sheet chi tiết rồi mở sheet nhập lý do (không chồng hai bảng lên nhau)
  const openReject = () => {
    if (!shownRecommendation) return
    const target = shownRecommendation
    // Bỏ lỗi của lần từ chối trước để sheet mới không hiện dòng lỗi cũ
    rejectRecommendation.reset()
    setRejectTarget(current => ({ recommendation: target, key: (current?.key ?? 0) + 1 }))
    closeSheet()
  }

  const submitReject = (reason: string) => {
    if (!rejectTarget) return
    rejectRecommendation.mutate(
      { recommendationId: rejectTarget.recommendation._id, reason },
      {
        onSuccess: () => {
          setRejectTarget(null)
          toast.show(t('Đã từ chối khuyến nghị'))
        },
      },
    )
  }

  const renderList = () => {
    if (recommendationsQuery.isLoading) {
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
    if (recommendationsQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được khuyến nghị')}
          actionLabel={t('Thử lại')}
          onAction={() => recommendationsQuery.refetch()}
        />
      )
    }
    if (recommendations.length === 0) {
      const isAll = statusFilter === 'all'
      return (
        <View style={styles.empty}>
          <Text variant="body" weight="semiBold">
            {isAll ? t('Chưa có khuyến nghị') : t('Không có khuyến nghị khớp bộ lọc')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {isAll
              ? t('Khuyến nghị xuất hiện khi một nhà yến gặp tình huống của luật chuyên gia.')
              : t('Thử chọn trạng thái khác.')}
          </Text>
        </View>
      )
    }
    return recommendations.map((recommendation, index) => (
      <RecommendationRow
        key={recommendation._id}
        recommendation={recommendation}
        houseName={houseNameOf(recommendation)}
        hasDivider={index < recommendations.length - 1}
        canDecide={canDecide}
        onPress={() => {
          acceptRecommendation.reset()
          setSelected(recommendation)
        }}
      />
    ))
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa có trang trại nào')} />
    const awaiting = openCount.data ?? 0
    return (
      <>
        <FarmHouseFilterBar
          farms={farmQuery.farms}
          farm={farm}
          onSelectFarm={farmId => {
            setPickedHouseId(null)
            setPickedFarmId(farmId)
            rememberFarm(farmId)
          }}
          houses={houses}
          house={house}
          onSelectHouse={setPickedHouseId}
          allHouses={{ label: t('Tất cả nhà'), onSelect: () => setPickedHouseId(null) }}
        />
        <Card>
          <ChoiceChips
            placement="card"
            options={RECOMMENDATION_STATUS_FILTERS.map(id => {
              const label = id === 'all' ? t('Tất cả') : getRecommendationStatusLabel(id)
              return { id, label: id === 'OPEN' && awaiting > 0 ? `${label} (${awaiting})` : label }
            })}
            selectedId={statusFilter}
            onSelect={setStatusFilter}
            accessibilityLabel={t('Lọc trạng thái')}
          />
          <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderList()}</View>
        </Card>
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
            'Mỗi ngày sau khi đánh giá, hệ thống xem các luật của chuyên gia; nhà nào gặp tình huống của luật thì có khuyến nghị. Chấp nhận thì hệ thống mở phiếu công việc hoặc đổi tham số mọi Zone của nhà, và đo hiệu quả sau 7 ngày.',
          )}
        </Text>
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Khuyến nghị')} onBack={goBack} />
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
      <RecommendationSheet
        recommendation={shownRecommendation}
        houseName={shownRecommendation ? houseNameOf(shownRecommendation) : '_'}
        canDecide={canDecide}
        isAccepting={acceptRecommendation.isPending}
        error={acceptRecommendation.error ? getDecisionErrorMessage(acceptRecommendation.error) : null}
        onAccept={accept}
        onReject={openReject}
        onOpenWorkOrder={workOrderId => {
          closeSheet()
          router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
        }}
        onClose={closeSheet}
      />
      {rejectTarget && (
        <ReasonSheet
          key={rejectTarget.key}
          visible
          title={t('Từ chối khuyến nghị')}
          description={t('Ghi lý do để chuyên gia xem lại luật.')}
          placeholder={t('Vì sao không làm theo khuyến nghị này…')}
          submitLabel={t('Từ chối')}
          isSubmitting={rejectRecommendation.isPending}
          error={rejectRecommendation.error ? getDecisionErrorMessage(rejectRecommendation.error) : null}
          onSubmit={submitReject}
          onClose={() => setRejectTarget(null)}
        />
      )}
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  list: { borderTopWidth: BorderWidth.hairline },
  empty: { gap: Spacing.xs, paddingVertical: Spacing.lg },
  more: { alignSelf: 'center' },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertRecommendationsScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function RecommendationsScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <ExpertRecommendationsScreen />
  // Kỹ thuật viên: màn riêng theo nhà được giao, chỉ xem
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianRecommendations />
  return <RecommendationsOperationsScreen />
}
