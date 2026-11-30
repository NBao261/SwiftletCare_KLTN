import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router, type Href } from 'expo-router'
import {
  CalendarXIcon,
  ClipboardTextIcon,
  CloudRainIcon,
  FileTextIcon,
  SlidersHorizontalIcon,
  WarningCircleIcon,
  type Icon,
} from 'phosphor-react-native'
import { CappedList } from '@/components/common/CappedList'
import { RetryLine } from '@/components/common/RetryLine'
import { HomeSection } from '@/components/home/HomeSection'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { ReviewDecisionSheets } from '@/components/review/ReviewDecisionSheets'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmPendingReports } from '@/hooks/analytics/useFarmPendingReports'
import { useFarmsPendingWork } from '@/hooks/analytics/useFarmsPendingWork'
import { useExpertQueue } from '@/hooks/expert-activity/useExpertQueue'
import { useExpertQueues } from '@/hooks/expert-activity/useExpertQueues'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useParameterReviewList } from '@/hooks/expert-activity/useParameterReviewList'
import { useProposalList } from '@/hooks/expert-activity/useProposalList'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useFarmHealthDisagreements } from '@/hooks/health/useFarmHealthDisagreements'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CoefficientProposal, ExpertQueueItem, ExpertQueueKind, ParameterReview } from '@/types'
import { describeReviewChanges, getDetailPreview, getProposalLines } from '@/utils/account.utils'
import { formatDateTime, formatTimeAgo, getVietnamDate } from '@/utils/date.utils'
import {
  countExpertQueue,
  disagreementToQueueItem,
  findQueueGroup,
  getDisagreementWindow,
  getExpertQueueKindLabel,
  getQueueItemHref,
  mergeQueueGroups,
  reportToQueueItem,
} from '@/utils/expertQueue.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'

const SKELETON_HEIGHT = 160
const LIST_SKELETON_HEIGHT = 120
// Hàng việc chỉ trả 5 việc đầu mỗi nhóm; mục duyệt và gợi ý hệ số tải đủ theo trang để xử lý ngay trên màn
const QUEUE_LINK_KINDS: readonly ExpertQueueKind[] = [
  'alert_verdict',
  'weather_proposal',
  'report_conclusion',
  'disagreeing_day',
  'season_conclusion',
]
// Nhóm luôn có khung (cùng 4 ô đếm ở Trang chủ), hết việc thì khung báo "không có" như khung cảnh báo; nhóm khác hết việc thì ẩn
const ALWAYS_SHOWN_KINDS: ReadonlySet<ExpertQueueKind> = new Set([
  'alert_verdict',
  'parameter_review',
  'report_conclusion',
  'disagreeing_day',
])
// Câu khi nhóm không còn việc nào
const EMPTY_TEXTS: Partial<Record<ExpertQueueKind, string>> = {
  alert_verdict: 'Không có cảnh báo nào chờ bạn kết luận',
  report_conclusion: 'Không có báo cáo nào chờ kết luận',
  disagreeing_day: 'Không có ngày lệch nào',
  weather_proposal: 'Không có đề xuất luật thời tiết nào',
  season_conclusion: 'Không có mùa vụ nào chờ kết luận',
}

const KIND_ICONS: Record<ExpertQueueKind, Icon> = {
  alert_verdict: WarningCircleIcon,
  parameter_review: SlidersHorizontalIcon,
  coefficient_proposal: SlidersHorizontalIcon,
  weather_proposal: CloudRainIcon,
  report_conclusion: FileTextIcon,
  disagreeing_day: CalendarXIcon,
  profile_draft: ClipboardTextIcon,
  recommendation_rule: ClipboardTextIcon,
  season_conclusion: ClipboardTextIcon,
}

interface ExpertQueueSectionsProps {
  // Một farm, hoặc mọi farm (chip "Tất cả trang trại"): nhiều farm thì việc gộp chung một danh sách mỗi nhóm, không tách theo farm
  farmIds: string[]
  // Câu báo kết quả, màn hiện bằng Toast
  onDone: (message: string) => void
  // Trang chủ của chuyên gia tự vẽ cảnh báo chờ kết luận (kèm kết quả kiểm tại chỗ) nên bỏ nhóm đó ở đây
  hidesAlertGroup?: boolean
  // Màn đang chứa danh sách (Trang chủ hoặc Việc chờ): màn mở từ đây bấm ‹ thì về đúng màn này
  returnTo: string
}

// Việc chờ chuyên gia của một farm (GET /expert-activity/queue, BR-22): cảnh báo suy luận chờ kết luận, thay đổi của chủ trại chờ
// duyệt (đủ 7 nhóm, theo cả farm — không lọc Zone nên mục của nhà và camera không bị giấu), gợi ý hệ số, đề xuất luật thời tiết,
// báo cáo chờ kết luận, ngày lệch, mùa vụ chờ kết luận (mở thẻ chu kỳ ở màn Thu hoạch). Mục duyệt và gợi ý hệ số quyết định ngay
// trong sheet; việc khác mở màn xử lý. Hồ sơ, luật khuyến nghị chỉ có trên web (Report 4 §5.4) nên chỉ báo số
export function ExpertQueueSections({ farmIds, onDone, hidesAlertGroup = false, returnTo }: ExpertQueueSectionsProps) {
  const palette = usePalette()
  const isCombined = farmIds.length > 1
  // Một farm: danh sách tải thêm theo trang; nhiều farm: mỗi farm một trang lớn rồi gộp
  const farmId = isCombined ? '' : (farmIds[0] ?? '')
  const singleQueueQuery = useExpertQueue(farmId, !isCombined)
  const combinedQueues = useExpertQueues(farmIds, isCombined)
  const queueQuery = isCombined
    ? {
        isLoading: combinedQueues.isLoading,
        isError: combinedQueues.isError,
        refetch: combinedQueues.refetch,
        data:
          combinedQueues.isLoading || combinedQueues.isError
            ? undefined
            : { groups: mergeQueueGroups([...combinedQueues.groupsByFarmId.values()]) },
      }
    : singleQueueQuery
  const singleReviewsQuery = useParameterReviewList(farmId, !isCombined, 'PENDING_REVIEW')
  const singleProposalsQuery = useProposalList(farmId, !isCombined, 'PROPOSED')
  const combinedDecisions = useFarmsPendingDecisions(farmIds, isCombined)
  const reviewsQuery = isCombined
    ? {
        isLoading: combinedDecisions.isReviewsLoading,
        isError: combinedDecisions.isReviewsError,
        refetch: combinedDecisions.refetchReviews,
        hasNextPage: false,
        isFetchingNextPage: false,
        fetchNextPage: () => undefined,
      }
    : singleReviewsQuery
  const proposalsQuery = isCombined
    ? {
        isLoading: combinedDecisions.isProposalsLoading,
        isError: combinedDecisions.isProposalsError,
        refetch: combinedDecisions.refetchProposals,
        hasNextPage: false,
        isFetchingNextPage: false,
        fetchNextPage: () => undefined,
      }
    : singleProposalsQuery
  // Hàng việc chờ chỉ trả 5 việc đầu mỗi nhóm: báo cáo chờ kết luận và ngày lệch còn nhiều hơn thì tải đủ danh sách để cuộn
  const queueGroups = queueQuery.data?.groups ?? []
  const reportGroup = findQueueGroup(queueGroups, 'report_conclusion')
  const dayGroup = findQueueGroup(queueGroups, 'disagreeing_day')
  const needsAllReports = Boolean(reportGroup && reportGroup.total > reportGroup.items.length)
  const needsAllDays = Boolean(dayGroup && dayGroup.total > dayGroup.items.length)
  const pendingReportsQuery = useFarmPendingReports(farmId, !isCombined && needsAllReports)
  const disagreementWindow = getDisagreementWindow(getVietnamDate())
  const disagreementsQuery = useFarmHealthDisagreements(
    farmId,
    disagreementWindow.from,
    disagreementWindow.to,
    !isCombined && needsAllDays,
  )
  const combinedWork = useFarmsPendingWork(
    farmIds,
    disagreementWindow.from,
    disagreementWindow.to,
    isCombined && (needsAllReports || needsAllDays),
  )
  const directory = useZoneDirectory()
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
  const [openedProposal, setOpenedProposal] = useState<CoefficientProposal | null>(null)

  if (queueQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
  if (queueQuery.isError || !queueQuery.data) {
    return (
      <EmptyState
        message={t('Không tải được việc chờ chuyên gia')}
        actionLabel={t('Thử lại')}
        onAction={() => queueQuery.refetch()}
      />
    )
  }

  const groups = queueQuery.data.groups
  const { webOnlyTotal } = countExpertQueue(groups)
  const reviews = isCombined ? combinedDecisions.reviews : flattenUniquePages(singleReviewsQuery.data?.pages)
  const proposals = isCombined ? combinedDecisions.proposals : flattenUniquePages(singleProposalsQuery.data?.pages)
  // Nhà theo tên (tên nhà không trùng trong một farm; gộp nhiều farm thì hai farm trùng tên nhà hiếm gặp, lấy nhà gặp trước): hàng
  // việc chỉ trả tên nhà
  const houseIdByName = new Map(
    [...directory.houseById.values()].filter(house => farmIds.includes(house.farm_id)).map(house => [house.name, house._id]),
  )

  // Nhà › Zone của một mục, tra tên từ danh sách đã tải
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    return [house?.name, zone?.name].filter(Boolean).join(' › ')
  }

  const openHref = (href: Href | null) => {
    if (href) router.push(href)
  }

  // Việc của một nhóm: danh sách đầy đủ khi đã tải (báo cáo, ngày lệch), không thì 5 việc đầu của hàng việc chờ
  const getGroupItems = (kind: ExpertQueueKind, queueItems: ExpertQueueItem[]): ExpertQueueItem[] => {
    if (isCombined && combinedWork.isLoaded && kind === 'report_conclusion') {
      const remindedIds = new Set(queueItems.filter(item => item.reminded).map(item => item.id))
      return combinedWork.reports.map(report => reportToQueueItem(report, remindedIds.has(report._id)))
    }
    if (isCombined && combinedWork.isLoaded && kind === 'disagreeing_day') return combinedWork.days.map(disagreementToQueueItem)
    if (kind === 'report_conclusion' && pendingReportsQuery.data) {
      const remindedIds = new Set(queueItems.filter(item => item.reminded).map(item => item.id))
      return flattenUniquePages(pendingReportsQuery.data.pages).map(report =>
        reportToQueueItem(report, remindedIds.has(report._id)),
      )
    }
    if (kind === 'disagreeing_day' && disagreementsQuery.data) return disagreementsQuery.data.map(disagreementToQueueItem)
    return queueItems
  }

  // Một nhóm: tối đa 5 dòng, nhiều hơn thì cuộn trong khung; chạm mở màn xử lý
  const renderLinkGroup = (kind: ExpertQueueKind) => {
    const group = findQueueGroup(groups, kind) ?? { kind, total: 0, items: [] }
    if (group.total === 0 && !ALWAYS_SHOWN_KINDS.has(kind)) return null
    const items = getGroupItems(kind, group.items)
    const KindIcon = KIND_ICONS[kind]
    const caption = (item: ExpertQueueItem) =>
      [
        item.house_name,
        kind === 'disagreeing_day' ? item.at : formatTimeAgo(item.at),
        item.reminded ? t('Chủ trại đã nhắc') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    return (
      <HomeSection
        key={kind}
        title={t('{label} ({count})', {
          label: getExpertQueueKindLabel(kind),
          count: group.total,
        })}
      >
        <Card style={styles.listCard}>
          <CappedList
            cardPaddingVertical={Spacing.xs}
            emptyText={t(EMPTY_TEXTS[kind] ?? 'Không còn việc nào trong mục này')}
            rows={items.map((item, index) => {
              const href = getQueueItemHref(
                kind,
                item,
                item.house_name ? houseIdByName.get(item.house_name) : undefined,
                returnTo,
              )
              return (
                <ProfileRow
                  key={item.id}
                  icon={KindIcon}
                  label={translateNotificationText(item.title)}
                  caption={caption(item)}
                  onPress={href ? () => openHref(href) : undefined}
                  hasDivider={index < items.length - 1}
                />
              )
            })}
          />
        </Card>
        {kind === 'report_conclusion' && pendingReportsQuery.hasNextPage && (
          <Button
            label={t('Xem thêm')}
            variant="link"
            loading={pendingReportsQuery.isFetchingNextPage}
            onPress={() => pendingReportsQuery.fetchNextPage()}
          />
        )}
        {group.total > items.length && !(kind === 'report_conclusion' && pendingReportsQuery.hasNextPage) && (
          <Text variant="small" color={palette.textSecondary}>
            {kind === 'alert_verdict'
              ? t('Đang hiện {shown}/{total}, phần còn lại xem ở tab Cảnh báo', { shown: items.length, total: group.total })
              : t('Đang hiện {shown}/{total} việc mới nhất', {
                  shown: items.length,
                  total: group.total,
                })}
          </Text>
        )}
      </HomeSection>
    )
  }

  const reviewTotal = findQueueGroup(groups, 'parameter_review')?.total ?? reviews.length
  const proposalTotal = findQueueGroup(groups, 'coefficient_proposal')?.total ?? proposals.length

  // Danh sách tải đủ theo trang của mục duyệt hoặc gợi ý hệ số: khung xương khi tải, dòng Thử lại khi lỗi
  const renderListState = (query: { isLoading: boolean; isError: boolean; refetch: () => unknown }, message: string) => {
    if (query.isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
    if (query.isError) return <RetryLine message={message} onRetry={() => void query.refetch()} />
    return null
  }

  return (
    <View style={styles.sections}>
      {!hidesAlertGroup && renderLinkGroup('alert_verdict')}
      {/* Thay đổi chờ duyệt luôn có khung; hết việc thì khung báo không có */}
      <HomeSection
        title={t('{label} ({count})', {
          label: getExpertQueueKindLabel('parameter_review'),
          count: reviewTotal,
        })}
      >
        {renderListState(reviewsQuery, t('Không tải được thay đổi chờ duyệt'))}
        {!reviewsQuery.isLoading && !reviewsQuery.isError && (
          <Card style={styles.listCard}>
            <CappedList
              cardPaddingVertical={Spacing.xs}
              emptyText={t('Không có thay đổi nào chờ duyệt')}
              rows={reviews.map((review, index) => (
                <ProfileRow
                  key={review._id}
                  icon={SlidersHorizontalIcon}
                  label={getParameterReviewGroupLabel(review.group)}
                  caption={[formatDateTime(review.updated_at || review.created_at), getScopeText(review.zone_id, review.house_id)]
                    .filter(Boolean)
                    .join('\n')}
                  details={getDetailPreview(describeReviewChanges(review))}
                  onPress={() => setOpenedReview(review)}
                  hasDivider={index < reviews.length - 1}
                />
              ))}
            />
          </Card>
        )}
        {reviewsQuery.hasNextPage && (
          <Button
            label={t('Xem thêm')}
            variant="link"
            loading={reviewsQuery.isFetchingNextPage}
            onPress={() => reviewsQuery.fetchNextPage()}
          />
        )}
      </HomeSection>
      {proposalTotal > 0 && (
        <HomeSection
          title={t('{label} ({count})', {
            label: getExpertQueueKindLabel('coefficient_proposal'),
            count: proposalTotal,
          })}
        >
          {renderListState(proposalsQuery, t('Không tải được gợi ý hệ số'))}
          {!proposalsQuery.isLoading && !proposalsQuery.isError && (
            <Card style={styles.listCard}>
              <CappedList
                cardPaddingVertical={Spacing.xs}
                emptyText={t('Không còn gợi ý hệ số nào chờ duyệt')}
                rows={proposals.map((proposal, index) => (
                  <ProfileRow
                    key={proposal._id}
                    icon={SlidersHorizontalIcon}
                    label={getScopeText(proposal.zone_id) || t('Gợi ý hệ số')}
                    caption={formatDateTime(proposal.created_at)}
                    details={getDetailPreview(getProposalLines(proposal))}
                    onPress={() => setOpenedProposal(proposal)}
                    hasDivider={index < proposals.length - 1}
                  />
                ))}
              />
            </Card>
          )}
          {proposalsQuery.hasNextPage && (
            <Button
              label={t('Xem thêm')}
              variant="link"
              loading={proposalsQuery.isFetchingNextPage}
              onPress={() => proposalsQuery.fetchNextPage()}
            />
          )}
        </HomeSection>
      )}
      {QUEUE_LINK_KINDS.filter(kind => kind !== 'alert_verdict').map(renderLinkGroup)}
      {webOnlyTotal > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Còn {count} việc xử lý trên bản web: hồ sơ cấu hình, luật khuyến nghị.', { count: webOnlyTotal })}
        </Text>
      )}

      <ReviewDecisionSheets
        review={openedReview}
        proposal={openedProposal}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => setOpenedProposal(null)}
        onDone={onDone}
        returnTo={returnTo}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  sections: { gap: Spacing.xl },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  listCard: { paddingVertical: Spacing.xs, overflow: 'hidden' },
})
