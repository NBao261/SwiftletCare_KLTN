import { Fragment, useState, type ReactNode } from 'react'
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
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAllFarmsPendingVerdicts } from '@/hooks/alert/useAllFarmsPendingVerdicts'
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
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import type { CoefficientProposal, ExpertQueueItem, ExpertQueueKind, ParameterReview } from '@/types'
import { describeReviewChanges, getDetailPreview, getProposalLines } from '@/utils/account.utils'
import { formatDateTime, formatTimeAgo, getVietnamDate } from '@/utils/date.utils'
import {
  alertToQueueItem,
  disagreementToQueueItem,
  findQueueGroup,
  getDisagreementWindow,
  getExpertQueueKindLabel,
  getQueueItemHref,
  mergeQueueGroups,
  reportToQueueItem,
} from '@/utils/expertQueue.utils'
import { PENDING_KIND_ORDER, QUEUE_GROUPS, getQueueGroupOf, type QueueGroupId } from '@/utils/pendingWork.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'
import { getReviewRowTitle, getReviewSourceLabel, isParameterProposal } from '@/utils/review.utils'

const SKELETON_HEIGHT = 160
const LIST_SKELETON_HEIGHT = 120
// Hàng việc chỉ trả 5 việc đầu mỗi nhóm; mục duyệt và gợi ý hệ số tải đủ theo trang để xử lý ngay trên màn
const QUEUE_LINK_KINDS: readonly ExpertQueueKind[] = [
  'alert_verdict',
  'weather_proposal',
  'profile_draft',
  'recommendation_rule',
  'report_conclusion',
  'disagreeing_day',
  'season_conclusion',
]
// Câu khi một loại việc không còn việc nào: một câu đầy đủ, đọc là hiểu (user, 02/12/2026)
const EMPTY_TEXTS: Record<ExpertQueueKind, string> = {
  alert_verdict: 'Không có cảnh báo nào chờ bạn kết luận',
  parameter_review: 'Không có thay đổi nào của chủ trại chờ duyệt',
  coefficient_proposal: 'Không có gợi ý hệ số nào chờ duyệt',
  report_conclusion: 'Không có báo cáo nào chờ kết luận',
  disagreeing_day: 'Không có ngày lệch nào',
  weather_proposal: 'Không có đề xuất luật thời tiết nào',
  season_conclusion: 'Không có mùa vụ nào chờ kết luận',
  profile_draft: 'Không có hồ sơ nào chờ duyệt',
  recommendation_rule: 'Không có luật nào chờ bật',
}

// Câu trong khung trắng của nhóm không còn việc (user, 02/12/2026: nhóm trống vẫn hiện, báo bằng khung trắng; không còn khung
// "Các mục đã hết việc" vì web không có)
const GROUP_EMPTY_TEXTS: Record<QueueGroupId, string> = {
  config_review: 'Không có thay đổi, hồ sơ hay luật nào chờ duyệt',
  algorithm_tuning: 'Không có gợi ý hệ số hay đề xuất luật thời tiết nào chờ duyệt',
  periodic_closing: 'Không có báo cáo, ngày lệch hay mùa vụ nào chờ kết luận',
}

// Icon của từng loại việc trong danh sách việc chờ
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
  // Màn đang chứa danh sách (Việc chờ, màn nhà yến): màn mở từ đây bấm ‹ thì về đúng màn này
  returnTo: string
  // Chỉ việc của một nhà (nhà đang xem ở Trang chủ khi mở màn Việc chờ, hoặc màn nhà yến); không truyền là mọi nhà
  houseId?: string | null
  // Chỉ các nhóm này (màn "Cần duyệt" / "Cần chốt số liệu" mở từ ô số ở Trang chủ, user 02/12/2026); không truyền là mọi nhóm
  groupIds?: readonly QueueGroupId[]
}

// Việc chờ chuyên gia của một farm (GET /expert-activity/queue, BR-22): cảnh báo suy luận chờ kết luận, thay đổi của chủ trại chờ
// duyệt (đủ 7 nhóm, theo cả farm — không lọc Zone nên mục của nhà và camera không bị giấu), gợi ý hệ số, đề xuất luật thời tiết,
// báo cáo chờ kết luận, ngày lệch, mùa vụ chờ kết luận (mở thẻ chu kỳ ở màn Thu hoạch). Mục duyệt và gợi ý hệ số quyết định ngay
// trong sheet; việc khác mở màn xử lý, kể cả hồ sơ cấu hình bản nháp và luật khuyến nghị chờ bật (màn profiles/, recommendation-rules/)
export function ExpertQueueSections({ farmIds, onDone, returnTo, houseId = null, groupIds }: ExpertQueueSectionsProps) {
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
            : {
                groups: mergeQueueGroups([...combinedQueues.groupsByFarmId.values()]),
              },
      }
    : singleQueueQuery
  const singleReviewsQuery = useParameterReviewList(farmId, !isCombined, 'PENDING_REVIEW')
  // Đề xuất sửa thông số chưa áp (OPS-FR-010): cùng nhóm "thay đổi chờ duyệt" như hàng việc chờ của backend
  const singleProposedReviewsQuery = useParameterReviewList(farmId, !isCombined, 'PROPOSED')
  const singleProposalsQuery = useProposalList(farmId, !isCombined, 'PROPOSED')
  const combinedDecisions = useFarmsPendingDecisions(farmIds, isCombined)
  const reviewsQuery = isCombined
    ? {
        isLoading: combinedDecisions.isReviewsLoading,
        isError: combinedDecisions.isReviewsError,
        refetch: combinedDecisions.refetchReviews,
      }
    : {
        isLoading: singleReviewsQuery.isLoading || singleProposedReviewsQuery.isLoading,
        isError: singleReviewsQuery.isError || singleProposedReviewsQuery.isError,
        refetch: () => Promise.all([singleReviewsQuery.refetch(), singleProposedReviewsQuery.refetch()]),
      }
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
  // Lọc theo một nhà thì cần đủ danh sách, không chỉ 5 việc đầu, mới biết nhà đó còn việc nào
  const needsAllReports = Boolean(reportGroup && (houseId ? reportGroup.total > 0 : reportGroup.total > reportGroup.items.length))
  const needsAllDays = Boolean(dayGroup && (houseId ? dayGroup.total > 0 : dayGroup.total > dayGroup.items.length))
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
  // Danh sách tải theo trang hiện đủ, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp; nhiều dòng thì khung
  // cuộn bên trong (CappedList)
  useLoadAllPages(pendingReportsQuery, !isCombined && needsAllReports)
  useLoadAllPages(singleReviewsQuery, !isCombined)
  useLoadAllPages(singleProposedReviewsQuery, !isCombined)
  useLoadAllPages(singleProposalsQuery, !isCombined)
  // Cảnh báo chờ kết luận đầy đủ (tối đa 50 mỗi farm, cùng khoá với usePendingWork nên không gọi thêm), kể cả cảnh báo đã đóng
  const verdictsQuery = useAllFarmsPendingVerdicts(farmIds, true)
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
  const reviews = isCombined
    ? combinedDecisions.reviews
    : [...flattenUniquePages(singleReviewsQuery.data?.pages), ...flattenUniquePages(singleProposedReviewsQuery.data?.pages)].sort(
        (first, second) => second.created_at.localeCompare(first.created_at),
      )
  const proposals = isCombined ? combinedDecisions.proposals : flattenUniquePages(singleProposalsQuery.data?.pages)
  // Nhà theo tên (tên nhà không trùng trong một farm; gộp nhiều farm thì hai farm trùng tên nhà hiếm gặp, lấy nhà gặp trước): hàng
  // việc chỉ trả tên nhà
  const houseIdByName = new Map(
    [...directory.houseById.values()].filter(house => farmIds.includes(house.farm_id)).map(house => [house.name, house._id]),
  )

  // Nhà › Zone của một mục, tra tên từ danh sách đã tải
  const getScopeText = (zoneId?: string | null, itemHouseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(itemHouseId ?? zone?.house_id ?? '')
    return [house?.name, zone?.name].filter(Boolean).join(' › ')
  }

  const openHref = (href: Href | null) => {
    if (href) router.push(href)
  }

  // Nhà của một mục duyệt hoặc gợi ý hệ số: mục theo nhà ghi house_id, mục theo Zone tra nhà của Zone
  const houseOfZone = (zoneId?: string | null): string | null =>
    (zoneId ? directory.zoneById.get(zoneId)?.house_id : undefined) ?? null
  // Việc của hàng việc chờ có thuộc nhà đang lọc không; không lọc thì việc nào cũng giữ
  const isItemInHouse = (kind: ExpertQueueKind, item: ExpertQueueItem): boolean => {
    // Hồ sơ cấu hình, luật khuyến nghị thuộc cả farm: luôn hiện, không lọc theo nhà
    if (!houseId || kind === 'profile_draft' || kind === 'recommendation_rule') return true
    // Đề xuất luật thời tiết: id của việc là id nhà
    if (kind === 'weather_proposal') return item.id === houseId
    return item.house_name ? houseIdByName.get(item.house_name) === houseId : false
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
    if (kind === 'alert_verdict' && verdictsQuery.data) {
      return verdictsQuery.data.alerts.map(alert => {
        const alertHouseId = alert.house_id ?? houseOfZone(alert.zone_id)
        return alertToQueueItem(alert, (alertHouseId && directory.houseById.get(alertHouseId)?.name) || null)
      })
    }
    return queueItems
  }

  // Việc của một nhóm sau khi lọc nhà, và số trên tiêu đề
  const linkGroupOf = (kind: ExpertQueueKind) => {
    const group = findQueueGroup(groups, kind) ?? { kind, total: 0, items: [] }
    const items = getGroupItems(kind, group.items).filter(item => isItemInHouse(kind, item))
    const isFarmLevel = kind === 'profile_draft' || kind === 'recommendation_rule'
    return { items, isFarmLevel, shownTotal: houseId && !isFarmLevel ? items.length : group.total }
  }

  // Khung của một loại việc: tiêu đề phụ nhỏ bên trong khung nhóm
  const renderKindFrame = (key: string, title: string, children: ReactNode) => (
    <View key={key} style={styles.kindBlock}>
      <Text variant="body" weight="semiBold" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )

  // Một nhóm còn việc: tối đa 5 dòng, nhiều hơn thì cuộn trong khung; chạm mở màn xử lý
  const renderLinkGroup = (kind: ExpertQueueKind) => {
    const { items, isFarmLevel, shownTotal } = linkGroupOf(kind)
    const KindIcon = KIND_ICONS[kind]
    const caption = (item: ExpertQueueItem) =>
      [
        item.house_name,
        kind === 'disagreeing_day' ? item.at : formatTimeAgo(item.at),
        item.reminded ? t('Chủ trại đã nhắc') : null,
      ]
        .filter(Boolean)
        .join(' · ')
    return renderKindFrame(
      kind,
      t('{label} ({count})', {
        label: isFarmLevel
          ? t('{label} · cả trang trại', { label: getExpertQueueKindLabel(kind) })
          : getExpertQueueKindLabel(kind),
        count: shownTotal,
      }),
      <>
        <Card style={styles.listCard}>
          <CappedList
            cardPaddingVertical={Spacing.xs}
            emptyText={t(EMPTY_TEXTS[kind])}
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
        {shownTotal > items.length && !(kind === 'report_conclusion' && pendingReportsQuery.hasNextPage) && (
          <Text variant="small" color={palette.textSecondary}>
            {kind === 'alert_verdict'
              ? t('Đang hiện {shown}/{total}, phần còn lại xem ở tab Cảnh báo', { shown: items.length, total: shownTotal })
              : t('Đang hiện {shown}/{total} việc mới nhất', {
                  shown: items.length,
                  total: shownTotal,
                })}
          </Text>
        )}
      </>,
    )
  }

  // Lọc theo nhà đang chọn; không lọc thì số trên tiêu đề là tổng của hàng việc chờ (có thể nhiều hơn số đã tải)
  const shownReviews = houseId ? reviews.filter(review => (review.house_id ?? houseOfZone(review.zone_id)) === houseId) : reviews
  const shownProposals = houseId ? proposals.filter(proposal => houseOfZone(proposal.zone_id) === houseId) : proposals
  const reviewTotal = houseId ? shownReviews.length : (findQueueGroup(groups, 'parameter_review')?.total ?? reviews.length)
  const proposalTotal = houseId
    ? shownProposals.length
    : (findQueueGroup(groups, 'coefficient_proposal')?.total ?? proposals.length)

  // Danh sách tải đủ theo trang của mục duyệt hoặc gợi ý hệ số: khung xương khi tải, dòng Thử lại khi lỗi
  const renderListState = (query: { isLoading: boolean; isError: boolean; refetch: () => unknown }, message: string) => {
    if (query.isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
    if (query.isError) {
      return (
        <Card style={styles.emptyCard}>
          <RetryLine message={message} onRetry={() => void query.refetch()} />
        </Card>
      )
    }
    return null
  }

  // Loại việc được hiện: mọi loại, hoặc chỉ loại của các nhóm đã chọn (cảnh báo chờ kết luận không thuộc nhóm nào nên không có)
  const allowedKinds = groupIds
    ? new Set(QUEUE_GROUPS.filter(group => groupIds.includes(group.id)).flatMap(group => group.kinds))
    : null
  const isAllowed = (kind: ExpertQueueKind) => !allowedKinds || allowedKinds.has(kind)
  const linkKinds = QUEUE_LINK_KINDS.filter(kind => isAllowed(kind))
  const allSections: { kind: ExpertQueueKind; hasWork: boolean; count: number; render: () => ReactNode }[] = [
    ...linkKinds.map(kind => {
      const shownTotal = linkGroupOf(kind).shownTotal
      return { kind, hasWork: shownTotal > 0, count: shownTotal, render: () => renderLinkGroup(kind) }
    }),
    {
      kind: 'parameter_review' as const,
      // Hàng việc chờ báo 0 thì không có việc, kể cả khi danh sách tải lỗi (không hiện dòng lỗi thừa)
      hasWork:
        findQueueGroup(groups, 'parameter_review')?.total !== 0 &&
        (reviewsQuery.isLoading || reviewsQuery.isError || reviewTotal > 0),
      count: reviewTotal,
      render: () => renderReviews(),
    },
    {
      kind: 'coefficient_proposal' as const,
      hasWork:
        findQueueGroup(groups, 'coefficient_proposal')?.total !== 0 &&
        (proposalsQuery.isLoading || proposalsQuery.isError || proposalTotal > 0),
      count: proposalTotal,
      render: () => renderProposals(),
    },
  ]
  const sections = allSections.filter(section => isAllowed(section.kind))
  const order = (kind: ExpertQueueKind) => PENDING_KIND_ORDER.indexOf(kind)
  const workSections = sections.filter(section => section.hasWork).sort((first, second) => order(first.kind) - order(second.kind))

  function renderReviews() {
    return renderKindFrame(
      'parameter_review',
      t('{label} ({count})', { label: getExpertQueueKindLabel('parameter_review'), count: reviewTotal }),
      <>
        {renderListState(reviewsQuery, t('Không tải được thay đổi chờ duyệt'))}
        {!reviewsQuery.isLoading && !reviewsQuery.isError && (
          <Card style={styles.listCard}>
            <CappedList
              cardPaddingVertical={Spacing.xs}
              emptyText={t('Không có thay đổi nào chờ duyệt')}
              rows={shownReviews.map((review, index) => (
                <ProfileRow
                  key={review._id}
                  icon={SlidersHorizontalIcon}
                  label={getReviewRowTitle(review)}
                  caption={[
                    formatDateTime(review.updated_at || review.created_at),
                    getScopeText(review.zone_id, review.house_id),
                    isParameterProposal(review) ? getReviewSourceLabel(review.source) : null,
                  ]
                    .filter(Boolean)
                    .join('\n')}
                  details={getDetailPreview(describeReviewChanges(review))}
                  onPress={() => setOpenedReview(review)}
                  hasDivider={index < shownReviews.length - 1}
                />
              ))}
            />
          </Card>
        )}
      </>,
    )
  }

  function renderProposals() {
    return renderKindFrame(
      'coefficient_proposal',
      t('{label} ({count})', { label: getExpertQueueKindLabel('coefficient_proposal'), count: proposalTotal }),
      <>
        {renderListState(proposalsQuery, t('Không tải được gợi ý hệ số'))}
        {!proposalsQuery.isLoading && !proposalsQuery.isError && (
          <Card style={styles.listCard}>
            <CappedList
              cardPaddingVertical={Spacing.xs}
              emptyText={t('Không còn gợi ý hệ số nào chờ duyệt')}
              rows={shownProposals.map((proposal, index) => (
                <ProfileRow
                  key={proposal._id}
                  icon={SlidersHorizontalIcon}
                  label={getScopeText(proposal.zone_id) || t('Gợi ý hệ số')}
                  caption={formatDateTime(proposal.created_at)}
                  details={getDetailPreview(getProposalLines(proposal))}
                  onPress={() => setOpenedProposal(proposal)}
                  hasDivider={index < shownProposals.length - 1}
                />
              ))}
            />
          </Card>
        )}
      </>,
    )
  }

  const renderEmptyCard = (text: string) => (
    <Card style={styles.emptyCard}>
      <Text variant="body" color={palette.textSecondary}>
        {text}
      </Text>
    </Card>
  )

  // Các khung từ trên xuống: loại việc không thuộc nhóm nào (cảnh báo chờ kết luận ở màn Việc chờ), rồi 3 nhóm (QUEUE_GROUPS, hoặc
  // chỉ các nhóm đã chọn). Khung nào hết việc vẫn hiện, báo bằng khung trắng; giữa các khung có đường kẻ mảnh (user, 02/12/2026)
  const blocks: { key: string; node: ReactNode }[] = []
  for (const section of sections.filter(item => !getQueueGroupOf(item.kind))) {
    blocks.push({
      key: section.kind,
      node: section.hasWork
        ? section.render()
        : renderKindFrame(
            section.kind,
            t('{label} ({count})', { label: getExpertQueueKindLabel(section.kind), count: 0 }),
            renderEmptyCard(t(EMPTY_TEXTS[section.kind])),
          ),
    })
  }
  for (const group of QUEUE_GROUPS.filter(item => !groupIds || groupIds.includes(item.id))) {
    const groupSections = workSections.filter(section => group.kinds.includes(section.kind))
    const groupTotal = groupSections.reduce((sum, section) => sum + section.count, 0)
    blocks.push({
      key: group.id,
      node: (
        <HomeSection title={t('{label} ({count})', { label: t(group.title), count: groupTotal })}>
          {groupSections.length > 0 ? (
            <View style={styles.groupBody}>{groupSections.map(section => section.render())}</View>
          ) : (
            renderEmptyCard(t(GROUP_EMPTY_TEXTS[group.id]))
          )}
        </HomeSection>
      ),
    })
  }

  return (
    <View style={styles.sections}>
      {blocks.map((block, index) => (
        <Fragment key={block.key}>
          {index > 0 && <View style={[styles.divider, { backgroundColor: palette.divider }]} />}
          {block.node}
        </Fragment>
      ))}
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
  sections: { gap: Spacing.lg },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  listCard: { paddingVertical: Spacing.xs, overflow: 'hidden' },
  emptyCard: { paddingVertical: Spacing.md },
  // Đường kẻ mảnh giữa các khung
  divider: { height: BorderWidth.hairline },
  // Khung nhóm: các loại việc cách nhau rõ hơn dòng trong một loại
  groupBody: { gap: Spacing.lg },
  kindBlock: { gap: Spacing.sm },
})
