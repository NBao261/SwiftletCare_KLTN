import { router } from 'expo-router'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { CoefficientProposalSheet } from '@/components/review/CoefficientProposalSheet'
import { ParameterReviewSheet } from '@/components/review/ParameterReviewSheet'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import {
  getDecisionErrorMessage,
  isAlreadyHandled,
  useReviewDecisions,
  type ReviewDecisions,
} from '@/hooks/expert-activity/useReviewDecisions'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { getReviewEditHref } from '@/utils/expertQueue.utils'
import { t } from '@/utils/i18n.utils'

interface ReviewDecisionSheetsProps {
  // Mục duyệt hoặc gợi ý hệ số đang mở; null là đóng
  review: ParameterReview | null
  proposal: CoefficientProposal | null
  onCloseReview: () => void
  onCloseProposal: () => void
  // Câu báo kết quả, màn hiện bằng Toast
  onDone: (message: string) => void
  // Màn đang mở sheet: "Chỉnh thêm" mở Cài đặt nhà, bấm ‹ thì về đúng màn này
  returnTo: string
}

// Sheet nhập lý do từ chối gợi ý hệ số (bắt buộc có lý do, chủ trại thấy lý do); key đổi mỗi lần mở để ô nhập bắt đầu trống
export function ProposalRejectSheet({ decisions }: { decisions: ReviewDecisions }) {
  const { rejectProposal, rejectingProposal } = decisions
  return (
    <ReasonSheet
      key={rejectingProposal?._id ?? 'closed'}
      visible={rejectingProposal !== null}
      title={t('Từ chối gợi ý hệ số')}
      description={t('Chủ trại sẽ thấy lý do này.')}
      placeholder={t('Lý do từ chối')}
      submitLabel={t('Từ chối')}
      isSubmitting={rejectProposal.isPending}
      error={
        rejectProposal.error && !isAlreadyHandled(rejectProposal.error) ? getDecisionErrorMessage(rejectProposal.error) : null
      }
      onSubmit={decisions.submitReject}
      onClose={decisions.cancelReject}
    />
  )
}

// Các sheet quyết định của chuyên gia (BR-22, EXPERT-FR-010/011): mục duyệt thay đổi của chủ trại (chấp thuận, hoàn nguyên, chỉnh thêm),
// gợi ý hệ số (duyệt, từ chối kèm lý do). Dùng chung cho danh sách việc chờ, trang chi tiết thông báo (mở thẳng đúng mục) và thẻ duyệt
// nhanh ở Trang chủ (chạm thân thẻ); các quyết định nằm ở useReviewDecisions
export function ReviewDecisionSheets({
  review,
  proposal,
  onCloseReview,
  onCloseProposal,
  onDone,
  returnTo,
}: ReviewDecisionSheetsProps) {
  const directory = useZoneDirectory()
  const decisions = useReviewDecisions({ onDone })
  const { acceptReview, revertReview, approveProposal } = decisions

  // Nhà › Zone của một mục, tra tên từ danh sách đã tải
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    return [house?.name, zone?.name].filter(Boolean).join(' › ')
  }
  const reviewHouseId = review
    ? (review.house_id ?? (review.zone_id ? directory.zoneById.get(review.zone_id)?.house_id : undefined))
    : undefined
  // Nút "Chỉnh thêm" của mục đang mở: không biết nhà của mục thì không có nút
  const reviewEditHref = review ? getReviewEditHref(review, reviewHouseId, returnTo) : null

  // Đóng sheet; mutation đã gặp lỗi được reset để lần mở sau không còn câu lỗi cũ
  const closeReview = () => {
    acceptReview.reset()
    revertReview.reset()
    onCloseReview()
  }
  const closeProposal = () => {
    approveProposal.reset()
    onCloseProposal()
  }
  const reviewError = acceptReview.error ?? revertReview.error

  return (
    <>
      <ParameterReviewSheet
        review={review}
        scopeText={review ? getScopeText(review.zone_id, review.house_id) : ''}
        isAccepting={acceptReview.isPending}
        isReverting={revertReview.isPending}
        error={reviewError && !isAlreadyHandled(reviewError) ? getDecisionErrorMessage(reviewError) : null}
        onAccept={() => review && decisions.accept(review, onCloseReview)}
        onRevert={() => review && decisions.revert(review, onCloseReview)}
        onEdit={
          reviewEditHref
            ? () => {
                onCloseReview()
                router.push(reviewEditHref)
              }
            : null
        }
        onClose={closeReview}
      />
      <CoefficientProposalSheet
        proposal={proposal}
        scopeText={proposal ? getScopeText(proposal.zone_id) : ''}
        isApproving={approveProposal.isPending}
        error={
          approveProposal.error && !isAlreadyHandled(approveProposal.error)
            ? getDecisionErrorMessage(approveProposal.error)
            : null
        }
        onApprove={() => proposal && decisions.approve(proposal, onCloseProposal)}
        onReject={() => {
          if (!proposal) return
          decisions.startReject(proposal)
          onCloseProposal()
        }}
        onClose={closeProposal}
      />
      <ProposalRejectSheet decisions={decisions} />
    </>
  )
}
