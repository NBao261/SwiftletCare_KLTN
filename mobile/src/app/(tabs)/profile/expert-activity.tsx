import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowsClockwiseIcon, CheckCircleIcon, ClockIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { ActivityDetailSheet } from '@/components/profile/ActivityDetailSheet'
import { ActivityFilterRow } from '@/components/profile/ActivityFilterRow'
import { ActivityStatusPanel } from '@/components/profile/ActivityStatusPanel'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { ReviewDecisionSheets } from '@/components/review/ReviewDecisionSheets'
import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { FormMessage } from '@/components/ui/form-message'
import { EmptyState } from '@/components/ui/empty-state'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useExpertActivityCounts } from '@/hooks/expert-activity/useExpertActivityCounts'
import { useExpertActivityLists } from '@/hooks/expert-activity/useExpertActivityLists'
import { useExpertActivityScope } from '@/hooks/expert-activity/useExpertActivityScope'
import { useExpertActivityTab } from '@/hooks/expert-activity/useExpertActivityTab'
import { usePendingExpertReviewCountOfFarms } from '@/hooks/expert-activity/usePendingExpertReviewCountOfFarms'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { CoefficientProposal, ParameterReview, ParameterReviewStatus, ProposalStatus } from '@/types'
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
import {
  type ActivityTab,
  PROPOSAL_STATUS_OPTIONS,
  type ProposalFilter,
  type ProposalItem,
  REVIEW_STATUS_OPTIONS,
  type ReviewStatusFilter,
} from '@/utils/expertActivity.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { getReviewSourceLabel } from '@/utils/review.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Giá trị "Tất cả" của bảng chọn loại quyết định, trang trại, nhà
const ALL_TYPES = '__all__'
const ALL_FARMS = '__all-farms__'
const ALL_HOUSES = '__all-houses__'

// Màn này khi mở lại sau "Chỉnh thêm" của sheet quyết định
const PROPOSALS_RETURN_TO = '/(tabs)/profile/expert-activity'

// Biểu tượng theo trạng thái mục chờ duyệt / đề xuất
function getStatusIcon(status: ParameterReviewStatus | ProposalStatus) {
  if (isReviewPending(status) || status === 'PROPOSED') return ClockIcon
  return status === 'REVERTED' || status === 'REJECTED' ? ArrowsClockwiseIcon : CheckCircleIcon
}

// Trạng thái của một đề xuất sửa thông số theo chữ của web: chờ quyết định, đã áp dụng, đã bác
function getParameterProposalStatusLabel(status: ParameterReviewStatus): string {
  if (status === 'PROPOSED') return t('Chờ quyết định')
  if (status === 'ACCEPTED') return t('Đã áp dụng')
  if (status === 'REJECTED') return t('Đã từ chối')
  return getReviewStatusLabel(status)
}

// Câu khi danh sách trống, như web: đang lọc "Chờ duyệt", một trạng thái khác, hoặc tất cả
function getEmptyText(isPendingFilter: boolean, isAll: boolean, pendingText: string): string {
  if (isPendingFilter) return pendingText
  return isAll ? t('Chưa có mục nào') : t('Không có mục nào ở trạng thái này')
}

/**
 * Hoạt động chuyên gia trên farm. Chủ trại (user, 05/12/2026, như hai trang Lịch sử quyết định và Duyệt & đề xuất của web):
 * hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà) cho cả 3 tab gạch chân — Quyết định của chuyên gia (EXPERT-FR-009, GET /expert-activity,
 * gồm cả quyết định chủ trại làm thay khi farm chưa có chuyên gia, BR-22; lọc loại, tổng số), Thay đổi tham số của chủ trại
 * (EXPERT-FR-010, kind=CHANGE, chỉ xem: giữ / hoàn tác là việc của chuyên gia) và Đề xuất (10/12/2026, như web: đề xuất sửa thông số
 * từ hiện trường — OPS-FR-010, kind=PROPOSAL — gộp với gợi ý hệ số, EXPERT-FR-011), mỗi tab lọc trạng thái, mặc định mục còn chờ, số
 * cam là mục còn chờ. Một đề xuất mở sheet quyết định, chỉ đọc với chủ trại ở mọi farm: chỉ chuyên gia áp / bác, farm chưa có
 * chuyên gia thì đề xuất chờ (BR-22, Report 3 4.10.0). Chuyên gia mở màn này chỉ thấy quyết định của mình, không có tab và hàng lọc. Danh sách tải hết các trang
 * (meta); đếm và lọc nằm ở các hook useExpertActivity…
 */
export default function ExpertActivityScreen() {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const user = useAuthStore(state => state.user)
  // Chuyên gia chỉ xem quyết định của mình; thay đổi chờ duyệt là việc của nó, nằm ở màn Việc chờ chuyên gia
  const isExpertView = canPerform(user, 'viewExpertQueue')
  // ‹ về màn đã mở màn này từ tab khác (Trang chủ, chi tiết thông báo); mở từ trang Tài khoản thì về trang Tài khoản
  const returnBack = useReturnBack()
  // ?tab=reviews|proposals mở thẳng tab đó (từ khối Hoạt động chuyên gia ở Trang chủ chủ trại)
  const params = useLocalSearchParams<{ tab?: string }>()
  const [tab, setTab] = useExpertActivityTab(params.tab)
  const scope = useExpertActivityScope(isExpertView)
  const { farm, farms, house, farmIds, showsFarmName, getScopeText } = scope
  // Lọc một loại quyết định; null là mọi loại
  const [actionType, setActionType] = useState<string | null>(null)
  const [isTypeSheetOpen, setTypeSheetOpen] = useState(false)
  // Bảng chọn trạng thái của tab Tham số / Hệ số (thay hàng chip phải vuốt ngang — user, 05/12/2026)
  const [isStatusSheetOpen, setStatusSheetOpen] = useState(false)
  const [reviewStatus, setReviewStatus] = useState<ReviewStatusFilter>('PENDING_REVIEW')
  const [proposalFilter, setProposalFilter] = useState<ProposalFilter>('PENDING')
  // Mục đang mở trong bảng chi tiết; null là bảng đóng
  const [openedDetail, setOpenedDetail] = useState<ActivityDetail | null>(null)
  // Đề xuất đang mở trong sheet quyết định; null là đóng
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
  const [openedProposal, setOpenedProposal] = useState<CoefficientProposal | null>(null)
  const toast = useToastMessage()
  const pendingCount = usePendingExpertReviewCountOfFarms(farmIds, !isExpertView)
  const listOptions = { farmIds, houseId: house?._id, tab, isExpertView, isInHouse: scope.isInHouse }
  const lists = useExpertActivityLists({ ...listOptions, actionType, reviewStatus, proposalFilter })
  const { typeCounts, statusCounts } = useExpertActivityCounts(listOptions)
  // Một số farm tải lỗi: vẫn hiện phần đã tải, báo một dòng cam vì danh sách và số chờ trên tab có thể thiếu (review PR, 07/12/2026)
  const hasFailedFarm = !isExpertView && (lists.hasFailedFarm || pendingCount.hasFailedFarm || pendingCount.isError)

  if (!canPerform(user, 'viewExpertActivity')) return <Redirect href="/(tabs)/profile" />

  const renderDecisions = () => {
    const total = lists.decisionTotal
    const isFiltered = Boolean(actionType || house)
    const countText =
      !isExpertView && total !== undefined
        ? isFiltered
          ? t('{count} quyết định khớp bộ lọc', { count: total })
          : t('{count} quyết định', { count: total })
        : ''
    return (
      <>
        {/* Số đếm bên trái, nút lọc bên phải; nút chỉ ghi tên loại đang lọc, không kèm chữ "Loại:" (user, 05/12/2026) */}
        <ActivityFilterRow
          countText={countText}
          filterLabel={actionType ? getExpertActionLabel(actionType) : t('Tất cả')}
          onOpenFilter={() => setTypeSheetOpen(true)}
        />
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

  const renderReviews = () => (
    <ActivityStatusPanel
      statusLabel={t(REVIEW_STATUS_OPTIONS.find(option => option.id === reviewStatus)?.label ?? '')}
      onOpenStatus={() => setStatusSheetOpen(true)}
      isLoading={lists.reviews.isLoading}
      isError={lists.reviews.isError}
      onRetry={() => void lists.reviews.refetch()}
      emptyText={getEmptyText(reviewStatus === 'PENDING_REVIEW', reviewStatus === 'ALL', t('Không có thay đổi nào chờ duyệt'))}
      rows={lists.reviews.items.map(review => ({
        id: review._id,
        icon: getStatusIcon(review.status),
        label: getParameterReviewGroupLabel(review.group),
        value: getReviewStatusLabel(review.status),
        // Giờ đứng đầu để không bị tên nhà dài đẩy mất; chi tiết chỉ vài dòng đầu, bấm để xem đủ
        caption: [formatDateTime(review.updated_at), getScopeText(review.zone_id, review.house_id)].filter(Boolean).join('\n'),
        details: getDetailPreview(describeReviewChanges(review)),
        onPress: () => setOpenedDetail(buildReviewDetail(review, getScopeText(review.zone_id, review.house_id))),
      }))}
    />
  )

  // Một dòng của tab Đề xuất: đề xuất sửa thông số luôn mở sheet của nó (chỉ đọc khi đã xử lý); gợi ý hệ số còn chờ mở sheet quyết
  // định, đã xử lý thì mở bảng chi tiết
  const toProposalRow = (item: ProposalItem) => {
    if (item.kind === 'parameter') {
      const { review } = item
      return {
        id: item.id,
        icon: getStatusIcon(review.status),
        label: `${getParameterReviewGroupLabel(review.group)} · ${getReviewSourceLabel(review.source)}`,
        value: getParameterProposalStatusLabel(review.status),
        caption: [formatDateTime(review.updated_at), getScopeText(review.zone_id, review.house_id)].filter(Boolean).join('\n'),
        details: getDetailPreview(describeReviewChanges(review)),
        onPress: () => setOpenedReview(review),
      }
    }
    const { proposal } = item
    return {
      id: item.id,
      icon: getStatusIcon(proposal.status),
      label: t('Gợi ý hệ số'),
      value: getReviewStatusLabel(proposal.status),
      caption: [formatDateTime(proposal.created_at), getScopeText(proposal.zone_id)].filter(Boolean).join('\n'),
      details: getDetailPreview(getProposalLines(proposal)),
      onPress: () =>
        proposal.status === 'PROPOSED'
          ? setOpenedProposal(proposal)
          : setOpenedDetail(buildProposalDetail(proposal, getScopeText(proposal.zone_id))),
    }
  }

  const renderProposals = () => (
    <ActivityStatusPanel
      statusLabel={t(PROPOSAL_STATUS_OPTIONS.find(option => option.id === proposalFilter)?.label ?? '')}
      onOpenStatus={() => setStatusSheetOpen(true)}
      isLoading={lists.proposals.isLoading}
      isError={lists.proposals.isError}
      onRetry={() => void lists.proposals.refetch()}
      emptyText={getEmptyText(proposalFilter === 'PENDING', proposalFilter === 'ALL', t('Không có đề xuất nào chờ quyết định'))}
      rows={lists.proposals.items.map(toProposalRow)}
    />
  )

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
              { id: 'proposals', label: t('Đề xuất'), count: pendingCount.proposals },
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
                  value: scope.pickedFarm?.name ?? t('Tất cả trang trại'),
                  sheetTitle: t('Chọn trang trại'),
                  options: [
                    { id: ALL_FARMS, label: t('Tất cả trang trại') },
                    ...farms.map(item => ({ id: item._id, label: item.name })),
                  ],
                  selectedId: scope.pickedFarm?._id ?? ALL_FARMS,
                  onSelect: id => scope.selectFarm(id === ALL_FARMS ? null : id),
                },
                {
                  key: 'house',
                  label: t('Nhà đang xem'),
                  value: house?.name ?? t('Tất cả nhà'),
                  sheetTitle: t('Chọn nhà yến'),
                  options: [
                    { id: ALL_HOUSES, label: t('Tất cả nhà') },
                    ...scope.houses.map(item => ({ id: item._id, label: item.name })),
                  ],
                  selectedId: house?._id ?? ALL_HOUSES,
                  onSelect: id => scope.selectHouse(id === ALL_HOUSES ? null : id),
                  disabled: scope.houses.length === 0,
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
        <FormMessage message={hasFailedFarm ? t('Một số trang trại không tải được, danh sách và số chờ có thể thiếu') : null} />
        {renderBody()}
      </ScrollView>
      {openedDetail && <ActivityDetailSheet detail={openedDetail} onClose={() => setOpenedDetail(null)} />}
      <ReviewDecisionSheets
        review={openedReview}
        proposal={openedProposal}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => setOpenedProposal(null)}
        onDone={toast.show}
        returnTo={PROPOSALS_RETURN_TO}
      />
      <OptionSheet
        visible={isTypeSheetOpen}
        title={t('Loại quyết định')}
        options={[
          { id: ALL_TYPES, label: t('Tất cả'), value: typeCounts ? String(typeCounts.total) : undefined },
          ...EXPERT_ACTION_TYPES.map(type => ({
            id: type,
            label: getExpertActionLabel(type),
            value: typeCounts ? String(typeCounts.byValue.get(type) ?? 0) : undefined,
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
        title={tab === 'proposals' ? t('Trạng thái đề xuất') : t('Trạng thái thay đổi tham số')}
        options={(tab === 'proposals' ? PROPOSAL_STATUS_OPTIONS : REVIEW_STATUS_OPTIONS).map(option => ({
          id: option.id,
          label: t(option.label),
          value: statusCounts
            ? String(option.id === 'ALL' ? statusCounts.total : (statusCounts.byValue.get(option.id) ?? 0))
            : undefined,
        }))}
        selectedId={tab === 'proposals' ? proposalFilter : reviewStatus}
        onSelect={id => {
          // Hai tab hai bộ trạng thái riêng: id luôn thuộc bộ của tab đang mở
          const proposalOption = PROPOSAL_STATUS_OPTIONS.find(option => option.id === id)
          const reviewOption = REVIEW_STATUS_OPTIONS.find(option => option.id === id)
          if (tab === 'proposals' && proposalOption) setProposalFilter(proposalOption.id)
          if (tab === 'reviews' && reviewOption) setReviewStatus(reviewOption.id)
          setStatusSheetOpen(false)
        }}
        onClose={() => setStatusSheetOpen(false)}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fixedArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.sm },
  content: { padding: Spacing.lg, gap: Spacing.lg },
})
