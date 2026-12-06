import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowsClockwiseIcon, CaretDownIcon, CheckCircleIcon, ClockIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { ActivityDetailSheet } from '@/components/profile/ActivityDetailSheet'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Button } from '@/components/ui/button'
import { CappedList } from '@/components/common/CappedList'
import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { useExpertActivityOfFarms } from '@/hooks/expert-activity/useExpertActivityOfFarms'
import { useParameterReviewsOfFarms } from '@/hooks/expert-activity/useParameterReviewsOfFarms'
import { usePendingExpertReviewCountOfFarms } from '@/hooks/expert-activity/usePendingExpertReviewCountOfFarms'
import { useProposalsOfFarms } from '@/hooks/expert-activity/useProposalsOfFarms'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { ChangeReviewStatus, ProposalStatus } from '@/types'
import {
  type ActivityDetail,
  buildProposalDetail,
  buildReviewDetail,
  describeReviewChanges,
  EXPERT_ACTION_TYPES,
  getDetailPreview,
  getExpertActionLabel,
  getProposalLines,
  getReviewStatusLabel,
  isReviewPending,
} from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

type ActivityTab = 'decisions' | 'reviews' | 'proposals'
type ReviewStatusFilter = ChangeReviewStatus | 'ALL'
type ProposalStatusFilter = ProposalStatus | 'ALL'

const LIST_SKELETON_HEIGHT = 160
// Giá trị "Tất cả" của bảng chọn loại quyết định, trang trại, nhà
const ALL_TYPES = '__all__'
const ALL_FARMS = '__all-farms__'
const ALL_HOUSES = '__all-houses__'

// Lọc trạng thái hai tab duyệt, cùng chữ và thứ tự với trang Duyệt & đề xuất của web; mặc định "Chờ duyệt"
const REVIEW_STATUS_OPTIONS: { id: ReviewStatusFilter; label: string }[] = [
  { id: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { id: 'ACCEPTED', label: 'Đã giữ' },
  { id: 'REVERTED', label: 'Đã hoàn tác' },
  { id: 'ADJUSTED', label: 'Chuyên gia đã chỉnh' },
  { id: 'ALL', label: 'Tất cả' },
]
const PROPOSAL_STATUS_OPTIONS: { id: ProposalStatusFilter; label: string }[] = [
  { id: 'PROPOSED', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đã duyệt và áp dụng' },
  { id: 'REJECTED', label: 'Đã từ chối' },
  { id: 'SUPERSEDED', label: 'Đã bị thay thế' },
  { id: 'ALL', label: 'Tất cả' },
]

// Biểu tượng theo trạng thái mục chờ duyệt / đề xuất
function getStatusIcon(status: ChangeReviewStatus | ProposalStatus) {
  if (isReviewPending(status)) return ClockIcon
  return status === 'REVERTED' || status === 'REJECTED' ? ArrowsClockwiseIcon : CheckCircleIcon
}

// Câu khi danh sách trống, như web: đang lọc "Chờ duyệt", một trạng thái khác, hoặc tất cả
function getEmptyText(isPendingFilter: boolean, isAll: boolean, pendingText: string): string {
  if (isPendingFilter) return pendingText
  return isAll ? t('Chưa có mục nào') : t('Không có mục nào ở trạng thái này')
}

/**
 * Hoạt động chuyên gia trên farm. Chủ trại (user, 05/12/2026, như hai trang Lịch sử quyết định và Duyệt & đề xuất của web; chỉ xem):
 * hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà) cho cả 3 tab gạch chân — Quyết định của chuyên gia (EXPERT-FR-009, GET /expert-activity,
 * gồm cả quyết định chủ trại làm thay khi farm chưa có chuyên gia, BR-22; lọc loại, tổng số), Thay đổi tham số (EXPERT-FR-010) và Gợi ý
 * hệ số (EXPERT-FR-011), mỗi tab lọc trạng thái, mặc định Chờ duyệt, số cam là mục còn chờ. Giữ / hoàn tác / duyệt là việc của chuyên
 * gia (màn Việc chờ chuyên gia). Chuyên gia mở màn này chỉ thấy quyết định của mình, không có tab và hàng lọc. Danh sách tải hết các
 * trang (meta)
 */
export default function ExpertActivityScreen() {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const user = useAuthStore(state => state.user)
  // Chuyên gia chỉ xem quyết định của mình; thay đổi chờ duyệt là việc của nó, nằm ở màn Việc chờ chuyên gia
  const isExpertView = canPerform(user, 'viewExpertQueue')
  // ‹ về màn đã mở màn này từ tab khác (Trang chủ, chi tiết thông báo); mở từ trang Tài khoản thì về trang Tài khoản
  const returnBack = useReturnBack()
  const params = useLocalSearchParams<{ tab?: string }>()
  // ?tab=reviews|proposals mở thẳng tab đó (từ khối Hoạt động chuyên gia ở Trang chủ chủ trại)
  const requestedTab: ActivityTab = params.tab === 'reviews' ? 'reviews' : params.tab === 'proposals' ? 'proposals' : 'decisions'
  const [tab, setTab] = useState<ActivityTab>(requestedTab)
  // Màn còn nằm trong ngăn Tài khoản nên mở lại không dựng lại: đổi tab theo tham số mới ngay trong lúc dựng (không mắc ở tab cũ —
  // "Xem tất cả" luôn về tab Quyết định, user 05/12/2026)
  const [syncedTab, setSyncedTab] = useState(requestedTab)
  if (requestedTab !== syncedTab) {
    setSyncedTab(requestedTab)
    setTab(requestedTab)
  }
  // Chuyên gia: farm đang xem như trước. Chủ trại: mặc định tất cả trang trại và tất cả nhà (user, 05/12/2026)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const farms = farmQuery.farms
  // Trang trại đang lọc; null là tất cả
  const [pickedFarmId, setPickedFarmId] = useState<string | null>(null)
  // Nhà đang lọc; null là tất cả nhà (của trang trại đang lọc, hoặc của mọi trang trại)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const pickedFarm = farms.find(item => item._id === pickedFarmId) ?? null
  const allHouses = useAllHouses().houses
  const houses = pickedFarm ? allHouses.filter(item => item.farm_id === pickedFarm._id) : allHouses
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  const farmIds = isExpertView ? [] : pickedFarm ? [pickedFarm._id] : farms.map(item => item._id)
  const showsFarmName = !pickedFarm && farms.length > 1
  // Lọc một loại quyết định; null là mọi loại
  const [actionType, setActionType] = useState<string | null>(null)
  const [isTypeSheetOpen, setTypeSheetOpen] = useState(false)
  // Bảng chọn trạng thái của tab Tham số / Hệ số (thay hàng chip phải vuốt ngang — user, 05/12/2026)
  const [isStatusSheetOpen, setStatusSheetOpen] = useState(false)
  const [reviewStatus, setReviewStatus] = useState<ReviewStatusFilter>('PENDING_REVIEW')
  const [proposalStatus, setProposalStatus] = useState<ProposalStatusFilter>('PROPOSED')
  const directory = useZoneDirectory()
  const pendingCount = usePendingExpertReviewCountOfFarms(farmIds, !isExpertView)
  // Cùng query với danh sách quyết định nên chỉ đọc lại số dòng cho dòng tổng số
  const decisionsQuery = useExpertActivityOfFarms(
    farmIds,
    !isExpertView && tab === 'decisions',
    actionType ?? undefined,
    house?._id,
  )
  // Số quyết định của từng loại trong bảng chọn "Loại" (user, 05/12/2026): đếm trên danh sách mọi loại theo trang trại · nhà đang lọc
  // (cùng query với danh sách khi chưa lọc loại nên không tải thêm)
  const allTypesQuery = useExpertActivityOfFarms(farmIds, !isExpertView && tab === 'decisions', undefined, house?._id)
  const countByAction = new Map<string, number>()
  for (const entry of allTypesQuery.entries) countByAction.set(entry.action, (countByAction.get(entry.action) ?? 0) + 1)
  const hasTypeCounts = !isExpertView && !allTypesQuery.isLoading && !allTypesQuery.isError
  // Số mục của từng trạng thái trong bảng chọn trạng thái: đếm trên danh sách mọi trạng thái theo trang trại · nhà đang lọc
  const allReviewsQuery = useParameterReviewsOfFarms(farmIds, tab === 'reviews', undefined)
  const allProposalsQuery = useProposalsOfFarms(farmIds, tab === 'proposals', undefined)
  const reviewsQuery = useParameterReviewsOfFarms(farmIds, tab === 'reviews', reviewStatus === 'ALL' ? undefined : reviewStatus)
  const proposalsQuery = useProposalsOfFarms(farmIds, tab === 'proposals', proposalStatus === 'ALL' ? undefined : proposalStatus)
  // Mục đang mở trong bảng chi tiết; null là bảng đóng
  const [openedDetail, setOpenedDetail] = useState<ActivityDetail | null>(null)

  if (!canPerform(user, 'viewExpertActivity')) return <Redirect href="/(tabs)/profile" />

  // Nơi áp dụng: nhà › khu vực, tra tên từ danh sách đã tải; không có thì bỏ
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const scopeHouse = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    const farmName = showsFarmName && scopeHouse ? farms.find(item => item._id === scopeHouse.farm_id)?.name : undefined
    return [farmName, scopeHouse?.name, zone?.name].filter(Boolean).join(' › ')
  }
  // API duyệt và đề xuất không lọc được theo nhà: lọc trên danh sách đã tải đủ
  const isInHouse = (zoneId?: string | null, houseId?: string | null): boolean =>
    !house || (houseId ?? (zoneId ? directory.zoneById.get(zoneId)?.house_id : undefined)) === house._id

  // Đếm theo trạng thái cho bảng chọn của tab đang mở (Tham số hoặc Hệ số), sau lọc nhà; đang tải / lỗi thì chưa có số
  const countByStatus = (statuses: string[]) => {
    const byStatus = new Map<string, number>()
    for (const status of statuses) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
    return { byStatus, total: statuses.length }
  }
  const statusCounts =
    tab === 'reviews' && !allReviewsQuery.isLoading && !allReviewsQuery.isError
      ? countByStatus(
          allReviewsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)).map(review => review.status),
        )
      : tab === 'proposals' && !allProposalsQuery.isLoading && !allProposalsQuery.isError
        ? countByStatus(
            allProposalsQuery.proposals.filter(proposal => isInHouse(proposal.zone_id)).map(proposal => proposal.status),
          )
        : null

  // Đổi trang trại thì về tất cả nhà; chọn một nhà thì lọc luôn trang trại của nhà đó
  const selectFarm = (nextFarmId: string) => {
    setPickedFarmId(nextFarmId === ALL_FARMS ? null : nextFarmId)
    setPickedHouseId(null)
  }
  const selectHouse = (nextHouseId: string) => {
    if (nextHouseId === ALL_HOUSES) {
      setPickedHouseId(null)
      return
    }
    setPickedHouseId(nextHouseId)
    const nextHouse = allHouses.find(item => item._id === nextHouseId)
    if (nextHouse) setPickedFarmId(nextHouse.farm_id)
  }

  const renderLoadState = (query: { isLoading: boolean; isError: boolean; refetch: () => unknown }) => {
    if (query.isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
    if (query.isError) {
      return (
        <EmptyState
          message={t('Không tải được hoạt động chuyên gia')}
          actionLabel={t('Thử lại')}
          onAction={() => void query.refetch()}
        />
      )
    }
    return null
  }

  const renderDecisions = () => {
    const total = decisionsQuery.isLoading || decisionsQuery.isError ? undefined : decisionsQuery.entries.length
    const isFiltered = Boolean(actionType || house)
    return (
      <>
        {/* Số đếm bên trái, nút lọc bên phải (user, 05/12/2026) */}
        <View style={styles.filterRow}>
          <Text variant="small" color={palette.textSecondary} style={styles.flex}>
            {!isExpertView && total !== undefined
              ? isFiltered
                ? t('{count} quyết định khớp bộ lọc', { count: total })
                : t('{count} quyết định', { count: total })
              : ''}
          </Text>
          <Button
            // Chỉ tên loại đang lọc, không kèm chữ "Loại:" (user, 05/12/2026)
            label={actionType ? getExpertActionLabel(actionType) : t('Tất cả')}
            variant="outline"
            size="sm"
            trailingIcon={CaretDownIcon}
            onPress={() => setTypeSheetOpen(true)}
          />
        </View>
        {isExpertView ? (
          <ExpertDecisionList farmId={farm?._id ?? ''} enabled actionType={actionType ?? undefined} />
        ) : (
          <ExpertDecisionList
            farmId=""
            farmIds={farmIds}
            enabled
            actionType={actionType ?? undefined}
            houseId={house?._id}
            showsFarmName={showsFarmName}
          />
        )}
      </>
    )
  }

  // Một hàng bộ lọc gọn như tab Quyết định: số mục đang hiện bên trái, nút "Trạng thái: … ▾" mở bảng chọn bên phải
  const renderStatusRow = (statusLabel: string, count: number | undefined) => (
    <View style={styles.filterRow}>
      <Text variant="small" color={palette.textSecondary} style={styles.flex}>
        {count !== undefined ? t('{count} mục', { count }) : ''}
      </Text>
      <Button
        label={statusLabel}
        variant="outline"
        size="sm"
        trailingIcon={CaretDownIcon}
        onPress={() => setStatusSheetOpen(true)}
      />
    </View>
  )

  const renderReviews = () => {
    const loadState = renderLoadState(reviewsQuery)
    const reviews = reviewsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id))
    return (
      <>
        {renderStatusRow(
          t(REVIEW_STATUS_OPTIONS.find(option => option.id === reviewStatus)?.label ?? ''),
          loadState ? undefined : reviews.length,
        )}
        {loadState ??
          (reviews.length === 0 ? (
            <EmptyState
              message={getEmptyText(
                reviewStatus === 'PENDING_REVIEW',
                reviewStatus === 'ALL',
                t('Không có thay đổi nào chờ duyệt'),
              )}
            />
          ) : (
            // Hiện đủ; nhiều dòng thì khung cố định cuộn bên trong, không có nút "Xem thêm" (user, 02/12/2026)
            <Card style={styles.listCard}>
              <CappedList
                cardPaddingVertical={Spacing.xs}
                emptyText=""
                rows={reviews.map((review, index) => (
                  <ProfileRow
                    key={review._id}
                    icon={getStatusIcon(review.status)}
                    label={getParameterReviewGroupLabel(review.group)}
                    value={getReviewStatusLabel(review.status)}
                    // Giờ đứng đầu để không bị tên nhà dài đẩy mất; chi tiết chỉ vài dòng đầu, bấm để xem đủ
                    caption={[formatDateTime(review.updated_at), getScopeText(review.zone_id, review.house_id)]
                      .filter(Boolean)
                      .join('\n')}
                    details={getDetailPreview(describeReviewChanges(review))}
                    onPress={() => setOpenedDetail(buildReviewDetail(review, getScopeText(review.zone_id, review.house_id)))}
                    hasDivider={index < reviews.length - 1}
                  />
                ))}
              />
            </Card>
          ))}
      </>
    )
  }

  const renderProposals = () => {
    const loadState = renderLoadState(proposalsQuery)
    const proposals = proposalsQuery.proposals.filter(proposal => isInHouse(proposal.zone_id))
    return (
      <>
        {renderStatusRow(
          t(PROPOSAL_STATUS_OPTIONS.find(option => option.id === proposalStatus)?.label ?? ''),
          loadState ? undefined : proposals.length,
        )}
        {loadState ??
          (proposals.length === 0 ? (
            <EmptyState
              message={getEmptyText(proposalStatus === 'PROPOSED', proposalStatus === 'ALL', t('Không có đề xuất nào chờ duyệt'))}
            />
          ) : (
            <Card style={styles.listCard}>
              <CappedList
                cardPaddingVertical={Spacing.xs}
                emptyText=""
                rows={proposals.map((proposal, index) => (
                  <ProfileRow
                    key={proposal._id}
                    icon={getStatusIcon(proposal.status)}
                    label={getScopeText(proposal.zone_id) || t('Gợi ý hệ số')}
                    value={getReviewStatusLabel(proposal.status)}
                    caption={formatDateTime(proposal.created_at)}
                    details={getDetailPreview(getProposalLines(proposal))}
                    onPress={() => setOpenedDetail(buildProposalDetail(proposal, getScopeText(proposal.zone_id)))}
                    hasDivider={index < proposals.length - 1}
                  />
                ))}
              />
            </Card>
          ))}
      </>
    )
  }

  const renderBody = () => {
    if (!farm) return <EmptyState message={t('Chưa có farm')} />
    if (isExpertView || tab === 'decisions') return renderDecisions()
    return tab === 'reviews' ? renderReviews() : renderProposals()
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Hoạt động chuyên gia')} onBack={returnBack ?? (() => router.back())} />
      {/* Ba tab gạch chân và hàng lọc phạm vi nằm ngoài vùng cuộn nên luôn thấy; số cam là mục còn chờ chuyên gia, như số trên tab của
          trang Duyệt & đề xuất ở web */}
      {!isExpertView && (
        <View style={styles.fixedArea}>
          <UnderlineTabs<ActivityTab>
            options={[
              // Tên ngắn vừa một dòng trên màn hẹp (user, 05/12/2026); tiêu đề màn đã nói là hoạt động chuyên gia
              { id: 'decisions', label: t('Quyết định') },
              { id: 'reviews', label: t('Tham số'), count: pendingCount.reviews },
              { id: 'proposals', label: t('Hệ số'), count: pendingCount.proposals },
            ]}
            selectedId={tab}
            onSelect={setTab}
            accessibilityLabel={t('Chọn danh sách')}
          />
          {farms.length > 0 && (
            <ScopeFilterBar
              fields={[
                {
                  key: 'farm',
                  label: t('Trang trại đang xem'),
                  value: pickedFarm?.name ?? t('Tất cả trang trại'),
                  sheetTitle: t('Chọn trang trại'),
                  options: [
                    { id: ALL_FARMS, label: t('Tất cả trang trại') },
                    ...farms.map(item => ({ id: item._id, label: item.name })),
                  ],
                  selectedId: pickedFarm?._id ?? ALL_FARMS,
                  onSelect: selectFarm,
                },
                {
                  key: 'house',
                  label: t('Nhà đang xem'),
                  value: house?.name ?? t('Tất cả nhà'),
                  sheetTitle: t('Chọn nhà yến'),
                  options: [
                    { id: ALL_HOUSES, label: t('Tất cả nhà') },
                    ...houses.map(item => ({ id: item._id, label: item.name })),
                  ],
                  selectedId: house?._id ?? ALL_HOUSES,
                  onSelect: selectHouse,
                  disabled: houses.length === 0,
                },
              ]}
            />
          )}
        </View>
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
      >
        {isExpertView && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Mọi quyết định bạn đã đưa ra trên {farm}.', { farm: farm?.name ?? '_' })}
          </Text>
        )}
        {renderBody()}
      </ScrollView>
      {openedDetail && <ActivityDetailSheet detail={openedDetail} onClose={() => setOpenedDetail(null)} />}
      <OptionSheet
        visible={isTypeSheetOpen}
        title={t('Loại quyết định')}
        options={[
          { id: ALL_TYPES, label: t('Tất cả'), value: hasTypeCounts ? String(allTypesQuery.entries.length) : undefined },
          ...EXPERT_ACTION_TYPES.map(type => ({
            id: type,
            label: getExpertActionLabel(type),
            value: hasTypeCounts ? String(countByAction.get(type) ?? 0) : undefined,
          })),
        ]}
        selectedId={actionType ?? ALL_TYPES}
        onSelect={id => {
          setActionType(id === ALL_TYPES ? null : id)
          setTypeSheetOpen(false)
        }}
        onClose={() => setTypeSheetOpen(false)}
      />
      <OptionSheet
        visible={isStatusSheetOpen}
        title={tab === 'proposals' ? t('Trạng thái gợi ý hệ số') : t('Trạng thái thay đổi tham số')}
        options={(tab === 'proposals' ? PROPOSAL_STATUS_OPTIONS : REVIEW_STATUS_OPTIONS).map(option => ({
          id: option.id,
          label: t(option.label),
          value: statusCounts
            ? String(option.id === 'ALL' ? statusCounts.total : (statusCounts.byStatus.get(option.id) ?? 0))
            : undefined,
        }))}
        selectedId={tab === 'proposals' ? proposalStatus : reviewStatus}
        onSelect={id => {
          // Hai tab hai bộ trạng thái riêng: id luôn thuộc bộ của tab đang mở
          const proposalOption = PROPOSAL_STATUS_OPTIONS.find(option => option.id === id)
          const reviewOption = REVIEW_STATUS_OPTIONS.find(option => option.id === id)
          if (tab === 'proposals' && proposalOption) setProposalStatus(proposalOption.id)
          if (tab === 'reviews' && reviewOption) setReviewStatus(reviewOption.id)
          setStatusSheetOpen(false)
        }}
        onClose={() => setStatusSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fixedArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.sm },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  listCard: { paddingVertical: Spacing.xs, overflow: 'hidden' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
})
