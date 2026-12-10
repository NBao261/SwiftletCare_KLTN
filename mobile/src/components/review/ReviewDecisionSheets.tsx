import { router } from 'expo-router'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { CoefficientProposalSheet } from '@/components/review/CoefficientProposalSheet'
import { ParameterProposalSheet } from '@/components/review/ParameterProposalSheet'
import { ParameterReviewSheet } from '@/components/review/ParameterReviewSheet'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useAuthStore } from '@/stores/authStore'
import {
  getApplyErrorMessage,
  getDecisionErrorMessage,
  isAlreadyHandled,
  useReviewDecisions,
  type ReviewDecisions,
} from '@/hooks/expert-activity/useReviewDecisions'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { getReviewEditHref } from '@/utils/expertQueue.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'
import { isParameterProposal } from '@/utils/review.utils'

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
  // Mở từ chính phiếu công việc này: đề xuất của phiếu không có nút "Mở phiếu công việc" (đang ở đó rồi)
  currentWorkOrderId?: string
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

// Sheet nhập lý do bác đề xuất sửa thông số (OPS-FR-010): người đề xuất thấy lý do
export function ReviewProposalRejectSheet({ decisions }: { decisions: ReviewDecisions }) {
  const { rejectReviewProposal, rejectingReview } = decisions
  return (
    <ReasonSheet
      key={rejectingReview?._id ?? 'closed'}
      visible={rejectingReview !== null}
      title={t('Bác đề xuất sửa thông số')}
      description={t('Người đề xuất sẽ thấy lý do này.')}
      placeholder={t('Lý do bác')}
      submitLabel={t('Bác')}
      isSubmitting={rejectReviewProposal.isPending}
      error={
        rejectReviewProposal.error && !isAlreadyHandled(rejectReviewProposal.error)
          ? getDecisionErrorMessage(rejectReviewProposal.error)
          : null
      }
      onSubmit={decisions.submitRejectReview}
      onClose={decisions.cancelRejectReview}
    />
  )
}

// Các sheet quyết định của chuyên gia (BR-22, EXPERT-FR-010/011): mục duyệt thay đổi của chủ trại (chấp thuận, hoàn nguyên, chỉnh thêm),
// đề xuất sửa thông số từ hiện trường (áp, bác kèm lý do — OPS-FR-010), gợi ý hệ số (duyệt, từ chối kèm lý do). Dùng chung cho danh sách việc chờ, trang chi tiết thông báo (mở thẳng đúng mục) và thẻ duyệt
// nhanh ở Trang chủ (chạm thân thẻ); các quyết định nằm ở useReviewDecisions
export function ReviewDecisionSheets({
  review,
  proposal,
  onCloseReview,
  onCloseProposal,
  onDone,
  returnTo,
  currentWorkOrderId,
}: ReviewDecisionSheetsProps) {
  const directory = useZoneDirectory()
  const decisions = useReviewDecisions({ onDone })
  const { acceptReview, revertReview, approveProposal, applyReviewProposal } = decisions
  const user = useAuthStore(state => state.user)
  // Mục đang mở là đề xuất chưa áp: sheet riêng (áp, bác) thay cho sheet giữ / hoàn nguyên
  const isProposalReview = review !== null && isParameterProposal(review)
  // Chủ trại chỉ quyết khi farm không có chuyên gia (BR-22); không quyết được thì sheet chỉ đọc
  const farmHasExpert = useFarmHasExpert(review?.farm_id ?? '')
  const canDecideProposal = canPerform(user, 'decideParameterProposal', { farmHasExpert })
  // Gợi ý hệ số: chuyên gia, hoặc chủ trại khi farm không có chuyên gia (BR-22)
  const coefficientFarmHasExpert = useFarmHasExpert(proposal?.farm_id ?? '')
  const canDecideCoefficient = canPerform(user, 'applyCoefficientSuggestion', { farmHasExpert: coefficientFarmHasExpert })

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
    applyReviewProposal.reset()
    onCloseReview()
  }
  const closeProposal = () => {
    approveProposal.reset()
    onCloseProposal()
  }
  const reviewError = acceptReview.error ?? revertReview.error

  return (
    <>
      <ParameterProposalSheet
        review={isProposalReview ? review : null}
        scopeText={review ? getScopeText(review.zone_id, review.house_id) : ''}
        canDecide={canDecideProposal}
        isApplying={applyReviewProposal.isPending}
        error={
          applyReviewProposal.error && !isAlreadyHandled(applyReviewProposal.error)
            ? getApplyErrorMessage(applyReviewProposal.error)
            : null
        }
        onApply={values => review && decisions.applyProposal(review, values, onCloseReview)}
        onReject={() => {
          if (!review) return
          decisions.startRejectReview(review)
          closeReview()
        }}
        onOpenWorkOrder={
          review?.work_order_id && review.work_order_id !== currentWorkOrderId
            ? () => {
                const workOrderId = review.work_order_id ?? ''
                closeReview()
                router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
              }
            : null
        }
        onClose={closeReview}
      />
      <ParameterReviewSheet
        review={isProposalReview ? null : review}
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
        canDecide={canDecideCoefficient}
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
      <ReviewProposalRejectSheet decisions={decisions} />
    </>
  )
}
