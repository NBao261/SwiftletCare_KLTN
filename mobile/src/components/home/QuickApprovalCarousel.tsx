import { useState } from 'react'
import { Alert as NativeAlert, FlatList, StyleSheet, View, useWindowDimensions } from 'react-native'
import { CaretRightIcon, CheckCircleIcon } from 'phosphor-react-native'
import { RetryLine } from '@/components/common/RetryLine'
import { HomeSection } from '@/components/home/HomeSection'
import { QUICK_APPROVAL_CARD_HEIGHT, QuickApprovalCard } from '@/components/home/QuickApprovalCard'
import { ProposalRejectSheet, ReviewDecisionSheets, ReviewProposalRejectSheet } from '@/components/review/ReviewDecisionSheets'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useReviewDecisions } from '@/hooks/expert-activity/useReviewDecisions'
import { useFarms } from '@/hooks/farm/useFarms'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { describeReviewChanges, getProposalLines } from '@/utils/account.utils'
import { getReviewRowTitle, hasProposedNumbers, isParameterProposal } from '@/utils/review.utils'
import { formatTimeAgo } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'

// Số thẻ tối đa; còn nhiều hơn thì thẻ cuối mở màn "Cần duyệt"
const MAX_CARDS = 10
// Phần thẻ sau ló ra ở mép phải, cho biết còn thẻ để vuốt
const NEXT_CARD_PEEK = 32
const CARD_GAP = Spacing.md

type QuickItem =
  | { kind: 'review'; id: string; at: string; review: ParameterReview }
  | { kind: 'proposal'; id: string; at: string; proposal: CoefficientProposal }

interface QuickApprovalCarouselProps {
  // Mọi farm chuyên gia thuộc về
  farmIds: string[]
  // Thuộc từ 2 farm: nơi của mỗi thẻ ghi kèm tên farm
  showsFarmName: boolean
  // Câu báo kết quả và câu lỗi, màn hiện bằng Toast
  onDone: (message: string) => void
  // Mở màn "Cần duyệt" đầy đủ
  onOpenAll: () => void
}

// Duyệt nhanh ở Trang chủ chuyên gia (user, 02/12/2026): thẻ cuộn ngang của những việc quyết được ngay một chạm — thay đổi của chủ
// trại chờ duyệt (Chấp thuận | Hoàn nguyên, hỏi lại trước khi hoàn nguyên) và gợi ý hệ số (Duyệt | Từ chối kèm lý do), BR-22,
// EXPERT-FR-010/011. Cùng nguồn với số đếm việc chờ (useFarmsPendingDecisions) nên không gọi thêm API. Chạm thân thẻ mở sheet chi tiết
export function QuickApprovalCarousel({ farmIds, showsFarmName, onDone, onOpenAll }: QuickApprovalCarouselProps) {
  const palette = usePalette()
  const { width: windowWidth } = useWindowDimensions()
  const directory = useZoneDirectory()
  const farmsQuery = useFarms()
  const decisionsQuery = useFarmsPendingDecisions(farmIds, farmIds.length > 0)
  const decisions = useReviewDecisions({ onDone, onFailed: onDone })
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
  const [openedProposal, setOpenedProposal] = useState<CoefficientProposal | null>(null)

  // Nơi của một mục: Nhà › Zone, thuộc từ 2 farm thì có tên farm phía trước
  const getScopeText = (zoneId?: string | null, itemHouseId?: string | null) => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(itemHouseId ?? zone?.house_id ?? '')
    const farmName = showsFarmName ? farmsQuery.data?.data.find(farm => farm._id === house?.farm_id)?.name : undefined
    return [farmName, house?.name, zone?.name].filter(Boolean).join(' › ')
  }

  const items: QuickItem[] = [
    ...decisionsQuery.reviews.map(review => ({
      kind: 'review' as const,
      id: review._id,
      at: review.updated_at || review.created_at,
      review,
    })),
    ...decisionsQuery.proposals.map(proposal => ({
      kind: 'proposal' as const,
      id: proposal._id,
      at: proposal.created_at,
      proposal,
    })),
  ].sort((first, second) => second.at.localeCompare(first.at))
  const visibleItems = items.slice(0, MAX_CARDS)
  const hasMore = items.length > MAX_CARDS
  const isLoading = decisionsQuery.isReviewsLoading || decisionsQuery.isProposalsLoading
  const isError = decisionsQuery.isReviewsError || decisionsQuery.isProposalsError
  const fullWidth = windowWidth - Spacing.lg * 2
  // Một thẻ thì rộng hết khung; nhiều thẻ thì thẻ sau ló ra để biết còn vuốt được
  const cardWidth = visibleItems.length + (hasMore ? 1 : 0) > 1 ? fullWidth - NEXT_CARD_PEEK : fullWidth

  const confirmRevert = (review: ParameterReview) =>
    NativeAlert.alert(
      t('Hoàn nguyên thay đổi?'),
      t('Giá trị trước lần sửa đầu của chủ trại được đặt lại và gửi xuống thiết bị. Chủ trại sẽ được báo.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        { text: t('Hoàn nguyên'), style: 'destructive', onPress: () => decisions.revert(review) },
      ],
    )

  // Nút đang gửi của một thẻ: chấp thuận / duyệt là nút chính, hoàn nguyên là nút phụ
  const getPendingAction = (item: QuickItem): 'primary' | 'secondary' | null => {
    if (decisions.pendingId !== item.id) return null
    return decisions.revertReview.isPending ? 'secondary' : 'primary'
  }

  const renderCard = (item: QuickItem) => {
    if (item.kind === 'review' && isParameterProposal(item.review)) {
      const review = item.review
      // Đề xuất sửa thông số (OPS-FR-010): áp ngay khi đã kèm số; không kèm số thì mở sheet để nhập trước
      return (
        <QuickApprovalCard
          width={cardWidth}
          scopeText={getScopeText(review.zone_id, review.house_id)}
          timeText={formatTimeAgo(item.at)}
          title={getReviewRowTitle(review)}
          summaryLines={describeReviewChanges(review)}
          secondaryLabel={t('Bác')}
          primaryLabel={t('Áp dụng')}
          onSecondary={() => decisions.startRejectReview(review)}
          onPrimary={() => (hasProposedNumbers(review) ? decisions.applyProposal(review, undefined) : setOpenedReview(review))}
          onOpen={() => setOpenedReview(review)}
          pendingAction={getPendingAction(item)}
        />
      )
    }
    if (item.kind === 'review') {
      const review = item.review
      return (
        <QuickApprovalCard
          width={cardWidth}
          scopeText={getScopeText(review.zone_id, review.house_id)}
          timeText={formatTimeAgo(item.at)}
          title={getParameterReviewGroupLabel(review.group)}
          summaryLines={describeReviewChanges(review)}
          secondaryLabel={t('Hoàn nguyên')}
          primaryLabel={t('Chấp thuận')}
          onSecondary={() => confirmRevert(review)}
          onPrimary={() => decisions.accept(review)}
          onOpen={() => setOpenedReview(review)}
          pendingAction={getPendingAction(item)}
        />
      )
    }
    const proposal = item.proposal
    return (
      <QuickApprovalCard
        width={cardWidth}
        scopeText={getScopeText(proposal.zone_id)}
        timeText={formatTimeAgo(item.at)}
        title={t('Gợi ý hệ số')}
        summaryLines={getProposalLines(proposal)}
        secondaryLabel={t('Từ chối')}
        primaryLabel={t('Duyệt')}
        onSecondary={() => decisions.startReject(proposal)}
        onPrimary={() => decisions.approve(proposal)}
        onOpen={() => setOpenedProposal(proposal)}
        pendingAction={getPendingAction(item)}
      />
    )
  }

  const renderBody = () => {
    if (isLoading) return <Skeleton width="100%" height={QUICK_APPROVAL_CARD_HEIGHT} radius={Radius.lg} />
    if (isError) {
      return (
        <RetryLine
          message={t('Không tải được việc cần duyệt')}
          onRetry={() => {
            void decisionsQuery.refetchReviews()
            void decisionsQuery.refetchProposals()
          }}
        />
      )
    }
    if (visibleItems.length === 0) {
      return (
        <Card style={styles.emptyCard}>
          <CheckCircleIcon size={20} color={palette.textSecondary} />
          <Text variant="body" color={palette.textSecondary} style={styles.flex}>
            {t('Không có thay đổi nào chờ bạn duyệt')}
          </Text>
        </Card>
      )
    }
    const data: (QuickItem | 'more')[] = hasMore ? [...visibleItems, 'more'] : visibleItems
    return (
      <FlatList
        horizontal
        data={data}
        keyExtractor={item => (item === 'more' ? 'more' : item.id)}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + CARD_GAP}
        decelerationRate="fast"
        // Hàng thẻ tràn ra sát mép màn, thẻ đầu vẫn thẳng lề với các khối khác
        style={styles.strip}
        contentContainerStyle={styles.stripContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) =>
          item === 'more' ? (
            <Card onPress={onOpenAll} style={[styles.moreCard, { width: cardWidth }]}>
              <Text variant="body" weight="semiBold" center>
                {t('Xem tất cả việc cần duyệt ({count})', { count: items.length })}
              </Text>
              <CaretRightIcon size={20} color={palette.text} weight="bold" />
            </Card>
          ) : (
            renderCard(item)
          )
        }
      />
    )
  }

  return (
    <HomeSection
      title={t('Duyệt nhanh ({count})', { count: items.length })}
      actionLabel={t('Xem tất cả')}
      hasChevron
      onAction={onOpenAll}
    >
      {renderBody()}
      <ReviewDecisionSheets
        review={openedReview}
        proposal={openedProposal}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => setOpenedProposal(null)}
        onDone={onDone}
        returnTo={RETURN_TO_HOME}
      />
      <ProposalRejectSheet decisions={decisions} />
      <ReviewProposalRejectSheet decisions={decisions} />
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strip: { marginHorizontal: -Spacing.lg },
  stripContent: { paddingHorizontal: Spacing.lg },
  separator: { width: CARD_GAP },
  emptyCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  moreCard: {
    height: QUICK_APPROVAL_CARD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
})
