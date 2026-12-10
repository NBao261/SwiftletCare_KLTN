import { useState } from 'react'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { ReviewDecisionSheets } from '@/components/review/ReviewDecisionSheets'
import { useSectionPendingItems, type SectionTarget } from '@/hooks/expert-activity/useSectionPendingText'
import type { CoefficientProposal, ParameterReview, ParameterReviewGroup } from '@/types'
import { describeReviewChanges, getProposalLines } from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'
import { getReviewRowTitle, isParameterProposal } from '@/utils/review.utils'

interface SectionPendingReviewsProps {
  farmId: string
  houseId: string
  group: ParameterReviewGroup
  target: SectionTarget
  // Câu báo kết quả, trang hiện bằng Toast
  onDone: (message: string) => void
}

// Danh sách "chờ bạn duyệt" trong một mục của Cài đặt nhà (user, 01/12/2026): thay đổi của chủ trại ở đúng mục đó (và gợi ý hệ số ở mục
// hệ số), chạm một dòng mở thẳng sheet Chấp thuận / Hoàn nguyên hoặc Duyệt / Từ chối, không phải quay về Trang chủ. Hết việc thì không
// hiện gì; chỉ chuyên gia có việc này (useSectionPendingItems trả rỗng với role khác)
export function SectionPendingReviews({ farmId, houseId, group, target, onDone }: SectionPendingReviewsProps) {
  const { reviews, proposals } = useSectionPendingItems(farmId)(group, target)
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
  const [openedProposal, setOpenedProposal] = useState<CoefficientProposal | null>(null)
  if (reviews.length === 0 && proposals.length === 0) return null

  return (
    <>
      <SettingsList isEmpty={false} emptyText="">
        {reviews.map((review, index) => (
          <SettingsListRow
            key={review._id}
            title={isParameterProposal(review) ? getReviewRowTitle(review) : t('Thay đổi của chủ trại chờ duyệt')}
            caption={[formatDateTime(review.updated_at || review.created_at), describeReviewChanges(review)[0]]
              .filter(Boolean)
              .join('\n')}
            hasDivider={index > 0}
            onPress={() => setOpenedReview(review)}
          />
        ))}
        {proposals.map((proposal, index) => (
          <SettingsListRow
            key={proposal._id}
            title={t('Gợi ý hệ số chờ duyệt')}
            caption={[formatDateTime(proposal.created_at), getProposalLines(proposal)[0]].filter(Boolean).join('\n')}
            hasDivider={reviews.length + index > 0}
            onPress={() => setOpenedProposal(proposal)}
          />
        ))}
      </SettingsList>
      <ReviewDecisionSheets
        review={openedReview}
        proposal={openedProposal}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => setOpenedProposal(null)}
        onDone={onDone}
        returnTo={buildHouseReturnTo(houseId)}
      />
    </>
  )
}
