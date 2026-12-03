import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { ArrowsClockwiseIcon, CaretDownIcon, CheckCircleIcon, ClockIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { ActivityDetailSheet } from '@/components/profile/ActivityDetailSheet'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Button } from '@/components/ui/button'
import { CappedList } from '@/components/common/CappedList'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useParameterReviewList } from '@/hooks/expert-activity/useParameterReviewList'
import { useProposalList } from '@/hooks/expert-activity/useProposalList'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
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
import { flattenUniquePages } from '@/utils/pagination.utils'

type ActivityTab = 'decisions' | 'reviews'

const LIST_SKELETON_HEIGHT = 160
// Giá trị "Tất cả" của bảng chọn loại quyết định
const ALL_TYPES = '__all__'

// Biểu tượng theo trạng thái mục chờ duyệt / đề xuất
function getStatusIcon(status: ChangeReviewStatus | ProposalStatus) {
  if (isReviewPending(status)) return ClockIcon
  return status === 'REVERTED' || status === 'REJECTED' ? ArrowsClockwiseIcon : CheckCircleIcon
}

/**
 * Hoạt động chuyên gia trên farm: lịch sử quyết định (EXPERT-FR-009, GET /expert-activity — gồm cả quyết định chủ trại
 * làm thay khi farm chưa có chuyên gia, BR-22), thay đổi của chủ trại chờ chuyên gia duyệt (EXPERT-FR-010) và gợi ý hệ số
 * đã gửi (EXPERT-FR-011). Mỗi danh sách tải theo trang (meta)
 */
export default function ExpertActivityScreen() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const { farm } = useCurrentFarm()
  const farmId = farm?._id ?? ''
  const [tab, setTab] = useState<ActivityTab>('decisions')
  // Lọc một loại quyết định; null là mọi loại
  const [actionType, setActionType] = useState<string | null>(null)
  const [isTypeSheetOpen, setTypeSheetOpen] = useState(false)
  // Chuyên gia chỉ xem quyết định của mình; thay đổi chờ duyệt là việc của nó, nằm ở màn Việc chờ chuyên gia
  const isExpertView = canPerform(user, 'viewExpertQueue')
  const directory = useZoneDirectory()
  const reviewsQuery = useParameterReviewList(farmId, tab === 'reviews')
  const proposalsQuery = useProposalList(farmId, tab === 'reviews')
  useLoadAllPages(reviewsQuery, tab === 'reviews')
  useLoadAllPages(proposalsQuery, tab === 'reviews')
  // Mục đang mở trong bảng chi tiết; null là bảng đóng
  const [openedDetail, setOpenedDetail] = useState<ActivityDetail | null>(null)

  if (!canPerform(user, 'viewExpertActivity')) return <Redirect href="/(tabs)/profile" />

  // Nơi áp dụng: nhà › khu vực, tra tên từ danh sách đã tải; không có thì bỏ
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    return [house?.name, zone?.name].filter(Boolean).join(' › ')
  }

  const renderReviews = () => {
    if (reviewsQuery.isLoading || proposalsQuery.isLoading) {
      return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
    }
    if (reviewsQuery.isError || proposalsQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được hoạt động chuyên gia')}
          actionLabel={t('Thử lại')}
          onAction={() => {
            void reviewsQuery.refetch()
            void proposalsQuery.refetch()
          }}
        />
      )
    }
    const reviews = flattenUniquePages(reviewsQuery.data?.pages)
    const proposals = flattenUniquePages(proposalsQuery.data?.pages)
    if (reviews.length === 0 && proposals.length === 0) {
      return <EmptyState message={t('Không có thay đổi nào chờ chuyên gia')} />
    }
    return (
      <>
        {reviews.length > 0 && (
          <View style={styles.group}>
            <Text variant="body" weight="semiBold">
              {t('Thay đổi tham số của bạn')}
            </Text>
            {/* Hiện đủ; nhiều dòng thì khung cố định cuộn bên trong, không có nút "Xem thêm" (user, 02/12/2026) */}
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
          </View>
        )}
        {proposals.length > 0 && (
          <View style={styles.group}>
            <Text variant="body" weight="semiBold">
              {t('Gợi ý hệ số bạn đã gửi')}
            </Text>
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
          </View>
        )}
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Hoạt động chuyên gia')} onBack={() => router.back()} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.lg + TAB_BAR_OVERLAP }]}
      >
        <Text variant="small" color={palette.textSecondary}>
          {isExpertView
            ? t('Mọi quyết định bạn đã đưa ra trên {farm}.', { farm: farm?.name ?? '_' })
            : t('Mọi quyết định của chuyên gia trên {farm} và các thay đổi của bạn đang chờ chuyên gia duyệt.', {
                farm: farm?.name ?? '_',
              })}
        </Text>
        {!isExpertView && (
          <ChoiceChips<ActivityTab>
            isFullBleed
            options={[
              { id: 'decisions', label: t('Quyết định của chuyên gia') },
              { id: 'reviews', label: t('Chờ duyệt') },
            ]}
            selectedId={tab}
            onSelect={setTab}
            accessibilityLabel={t('Chọn danh sách')}
          />
        )}
        {farm && tab === 'decisions' && (
          <Button
            label={t('Loại: {type}', { type: actionType ? getExpertActionLabel(actionType) : t('Tất cả') })}
            variant="outline"
            size="sm"
            trailingIcon={CaretDownIcon}
            onPress={() => setTypeSheetOpen(true)}
            style={styles.typeButton}
          />
        )}
        {!farm ? (
          <EmptyState message={t('Chưa có farm')} />
        ) : tab === 'decisions' ? (
          <ExpertDecisionList farmId={farmId} enabled actionType={actionType ?? undefined} />
        ) : (
          renderReviews()
        )}
      </ScrollView>
      {openedDetail && <ActivityDetailSheet detail={openedDetail} onClose={() => setOpenedDetail(null)} />}
      <OptionSheet
        visible={isTypeSheetOpen}
        title={t('Loại quyết định')}
        options={[
          { id: ALL_TYPES, label: t('Tất cả') },
          ...EXPERT_ACTION_TYPES.map(type => ({ id: type, label: getExpertActionLabel(type) })),
        ]}
        selectedId={actionType ?? ALL_TYPES}
        onSelect={id => {
          setActionType(id === ALL_TYPES ? null : id)
          setTypeSheetOpen(false)
        }}
        onClose={() => setTypeSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  group: { gap: Spacing.sm },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  listCard: { paddingVertical: Spacing.xs, overflow: 'hidden' },
  typeButton: { alignSelf: 'flex-start' },
})
