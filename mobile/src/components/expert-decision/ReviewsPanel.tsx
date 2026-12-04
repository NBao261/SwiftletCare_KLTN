import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { FilterChip } from '@/components/common/FilterChip'
import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { CoefficientProposalCard } from '@/components/expert-decision/CoefficientProposalCard'
import { ParameterReviewCard } from '@/components/expert-decision/ParameterReviewCard'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useParameterReviewList } from '@/hooks/expert-activity/useParameterReviewList'
import { usePendingExpertReviewCount } from '@/hooks/expert-activity/usePendingExpertReviewCount'
import { useProposalList } from '@/hooks/expert-activity/useProposalList'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import type { ChangeReviewStatus, Farm, ProposalStatus } from '@/types'
import { getReviewStatusLabel } from '@/utils/account.utils'
import { PROPOSAL_STATUSES, REVIEW_STATUSES } from '@/utils/expertDecision.utils'
import { t } from '@/utils/i18n.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'

type ReviewsTab = 'reviews' | 'proposals'

// Dòng "Tất cả trạng thái" của bảng chọn; không trùng trạng thái nào
const ALL_STATUSES = '__all__'
const CARD_SKELETON_HEIGHT = 140
const SKELETON_CARDS = 2

interface ReviewsPanelProps {
  farms: Farm[]
  farm: Farm
  onSelectFarm: (farmId: string) => void
}

// Phần "Duyệt & đề xuất" của màn Quyết định chuyên gia, như trang cùng tên của web, phần chủ trại chỉ xem: hàng lọc Trang trại, hai
// tab Thay đổi tham số (EXPERT-FR-010) · Đề xuất hệ số mờ (EXPERT-FR-011) có số mục còn chờ, lọc trạng thái (mặc định Chờ duyệt),
// rồi các thẻ mục. Chuyên gia giữ, hoàn tác hay duyệt ở màn của mình
export function ReviewsPanel({ farms, farm, onSelectFarm }: ReviewsPanelProps) {
  const palette = usePalette()
  const directory = useZoneDirectory()
  const [tab, setTab] = useState<ReviewsTab>('reviews')
  // Mặc định là mục còn chờ như web; null là tất cả trạng thái
  const [reviewStatus, setReviewStatus] = useState<ChangeReviewStatus | null>('PENDING_REVIEW')
  const [proposalStatus, setProposalStatus] = useState<ProposalStatus | null>('PROPOSED')
  const [isStatusSheetOpen, setStatusSheetOpen] = useState(false)
  const pending = usePendingExpertReviewCount(farm._id).data
  const isReviewTab = tab === 'reviews'
  const reviewsQuery = useParameterReviewList(farm._id, isReviewTab, reviewStatus ?? undefined)
  const proposalsQuery = useProposalList(farm._id, !isReviewTab, proposalStatus ?? undefined)
  // Hiện đủ mọi mục, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp, cả màn cuộn
  useLoadAllPages(reviewsQuery, isReviewTab)
  useLoadAllPages(proposalsQuery, !isReviewTab)
  const status = isReviewTab ? reviewStatus : proposalStatus
  const statusOptions: readonly (ChangeReviewStatus | ProposalStatus)[] = isReviewTab ? REVIEW_STATUSES : PROPOSAL_STATUSES

  const selectStatus = (id: string) => {
    setStatusSheetOpen(false)
    if (isReviewTab) setReviewStatus(REVIEW_STATUSES.find(item => item === id) ?? null)
    else setProposalStatus(PROPOSAL_STATUSES.find(item => item === id) ?? null)
  }

  const renderList = () => {
    const query = isReviewTab ? reviewsQuery : proposalsQuery
    if (query.isLoading) {
      return Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <Skeleton key={index} width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (query.isError) {
      return (
        <EmptyState
          message={
            isReviewTab ? t('Không tải được danh sách thay đổi tham số') : t('Không tải được danh sách đề xuất hệ số mờ')
          }
          actionLabel={t('Thử lại')}
          onAction={() => query.refetch()}
        />
      )
    }
    const reviews = flattenUniquePages(reviewsQuery.data?.pages)
    const proposals = flattenUniquePages(proposalsQuery.data?.pages)
    if ((isReviewTab ? reviews.length : proposals.length) === 0) {
      const isFiltered = status !== null
      return (
        <EmptyState
          message={
            isFiltered
              ? t('Không tìm thấy mục nào phù hợp bộ lọc.')
              : isReviewTab
                ? t('Chưa có thay đổi tham số nào cần duyệt.')
                : t('Chưa có đề xuất hệ số mờ nào.')
          }
          actionLabel={isFiltered ? t('Xem tất cả trạng thái') : undefined}
          onAction={isFiltered ? () => selectStatus(ALL_STATUSES) : undefined}
        />
      )
    }
    if (isReviewTab) {
      return reviews.map(review => <ParameterReviewCard key={review._id} review={review} directory={directory} />)
    }
    return proposals.map(proposal => (
      <CoefficientProposalCard key={proposal._id} proposal={proposal} directory={directory} />
    ))
  }

  return (
    <>
      <ScopeFilterBar
        fields={[
          {
            key: 'farm',
            label: t('Trang trại đang xem'),
            value: farm.name,
            sheetTitle: t('Chọn trang trại'),
            options: farms.map(item => ({ id: item._id, label: item.name })),
            selectedId: farm._id,
            onSelect: onSelectFarm,
          },
        ]}
      />
      <Card style={styles.filterCard}>
        <ChoiceChips<ReviewsTab>
          placement="card"
          options={[
            { id: 'reviews', label: t('Thay đổi tham số'), count: pending?.reviews },
            { id: 'proposals', label: t('Đề xuất hệ số mờ'), count: pending?.proposals },
          ]}
          selectedId={tab}
          onSelect={setTab}
          accessibilityLabel={t('Duyệt & đề xuất')}
        />
        <Text variant="small" color={palette.textSecondary}>
          {isReviewTab
            ? t('Thay đổi tham số của bạn áp dụng ngay, chuyên gia xem lại rồi giữ hoặc hoàn tác.')
            : t('Đề xuất hệ số mờ bạn gửi chỉ áp dụng khi chuyên gia duyệt.')}
        </Text>
        {/* Chỉ một ô lọc trạng thái như web, mặc định Chờ duyệt: đổi ô là đủ, không có nút Xoá lọc */}
        <View style={styles.filterRow}>
          <FilterChip
            label={status ? getReviewStatusLabel(status) : t('Tất cả trạng thái')}
            onPress={() => setStatusSheetOpen(true)}
            placement="card"
            accessibilityLabel={
              isReviewTab ? t('Lọc theo trạng thái duyệt tham số') : t('Lọc theo trạng thái đề xuất hệ số')
            }
          />
        </View>
      </Card>
      <View style={styles.list}>{renderList()}</View>
      <OptionSheet
        visible={isStatusSheetOpen}
        title={t('Trạng thái')}
        options={[
          { id: ALL_STATUSES, label: t('Tất cả trạng thái') },
          ...statusOptions.map(item => ({ id: item, label: getReviewStatusLabel(item) })),
        ]}
        selectedId={status ?? ALL_STATUSES}
        onSelect={selectStatus}
        onClose={() => setStatusSheetOpen(false)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  filterCard: { gap: Spacing.md },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  list: { gap: Spacing.sm },
})
