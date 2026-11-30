import { useState } from 'react'
import { router } from 'expo-router'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { CoefficientProposalSheet } from '@/components/review/CoefficientProposalSheet'
import { ParameterReviewSheet } from '@/components/review/ParameterReviewSheet'
import { useAcceptReview } from '@/hooks/expert-activity/useAcceptReview'
import { useApproveProposal } from '@/hooks/expert-activity/useApproveProposal'
import { useRejectProposal } from '@/hooks/expert-activity/useRejectProposal'
import { useRevertReview } from '@/hooks/expert-activity/useRevertReview'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { getReviewEditHref } from '@/utils/expertQueue.utils'
import { t } from '@/utils/i18n.utils'

// Câu lỗi khi duyệt (409 không hiện ở đây: sheet đóng và báo bằng Toast)
function getDecisionErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    400: t('Giá trị cũ không còn hợp lệ, hãy chỉnh thêm thay vì hoàn nguyên'),
  })
}

// 409: việc đã có người xử lý, danh sách đã tải lại và không còn mục này — bấm lại nút nào cũng chỉ trả 409
const isAlreadyHandled = (error: unknown) => readApiError(error).status === 409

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

// Các sheet quyết định của chuyên gia (BR-22, EXPERT-FR-010/011): mục duyệt thay đổi của chủ trại (chấp thuận, hoàn nguyên, chỉnh thêm),
// gợi ý hệ số (duyệt, từ chối kèm lý do). Dùng chung cho danh sách việc chờ và trang chi tiết thông báo (mở thẳng đúng mục)
export function ReviewDecisionSheets({
  review,
  proposal,
  onCloseReview,
  onCloseProposal,
  onDone,
  returnTo,
}: ReviewDecisionSheetsProps) {
  const directory = useZoneDirectory()
  const acceptReview = useAcceptReview()
  const revertReview = useRevertReview()
  const approveProposal = useApproveProposal()
  const rejectProposal = useRejectProposal()
  // Gợi ý đang nhập lý do từ chối; key đổi mỗi lần mở để ô nhập bắt đầu trống
  const [rejectingProposal, setRejectingProposal] = useState<CoefficientProposal | null>(null)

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

  // Đóng sheet và báo kết quả; mutation đã gặp 409 được reset để lần mở sau không còn câu lỗi cũ
  const closeReview = () => {
    acceptReview.reset()
    revertReview.reset()
    onCloseReview()
  }
  const closeProposal = () => {
    approveProposal.reset()
    onCloseProposal()
  }
  const closeWhenHandled = (error: unknown, close: () => void) => {
    if (!isAlreadyHandled(error)) return
    close()
    onDone(t('Việc này đã được xử lý, danh sách đã cập nhật'))
  }

  // Mỗi nút reset mutation của nút kia trước khi gọi: sheet chỉ hiện lỗi của lần bấm cuối
  const handleAccept = (target: ParameterReview) => {
    revertReview.reset()
    acceptReview.mutate(target._id, {
      onSuccess: () => {
        onCloseReview()
        onDone(t('Đã chấp thuận thay đổi, chủ trại sẽ được báo'))
      },
      onError: error => closeWhenHandled(error, closeReview),
    })
  }
  const handleRevert = (target: ParameterReview) => {
    acceptReview.reset()
    revertReview.mutate(target._id, {
      onSuccess: () => {
        onCloseReview()
        onDone(t('Đã hoàn nguyên, giá trị cũ đang gửi xuống thiết bị'))
      },
      onError: error => closeWhenHandled(error, closeReview),
    })
  }
  const handleApprove = (target: CoefficientProposal) =>
    approveProposal.mutate(target._id, {
      onSuccess: () => {
        onCloseProposal()
        onDone(t('Đã duyệt gợi ý, hệ số mới đang gửi xuống bộ điều khiển'))
      },
      onError: error => closeWhenHandled(error, closeProposal),
    })
  const handleReject = (target: CoefficientProposal, note: string) =>
    rejectProposal.mutate(
      { proposalId: target._id, note },
      {
        onSuccess: () => {
          setRejectingProposal(null)
          onDone(t('Đã từ chối gợi ý, chủ trại sẽ được báo'))
        },
        onError: error =>
          closeWhenHandled(error, () => {
            rejectProposal.reset()
            setRejectingProposal(null)
          }),
      },
    )
  const reviewError = acceptReview.error ?? revertReview.error

  return (
    <>
      <ParameterReviewSheet
        review={review}
        scopeText={review ? getScopeText(review.zone_id, review.house_id) : ''}
        isAccepting={acceptReview.isPending}
        isReverting={revertReview.isPending}
        error={reviewError && !isAlreadyHandled(reviewError) ? getDecisionErrorMessage(reviewError) : null}
        onAccept={() => review && handleAccept(review)}
        onRevert={() => review && handleRevert(review)}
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
          approveProposal.error && !isAlreadyHandled(approveProposal.error) ? getDecisionErrorMessage(approveProposal.error) : null
        }
        onApprove={() => proposal && handleApprove(proposal)}
        onReject={() => {
          rejectProposal.reset()
          setRejectingProposal(proposal)
          onCloseProposal()
        }}
        onClose={closeProposal}
      />
      <ReasonSheet
        key={rejectingProposal?._id ?? 'closed'}
        visible={rejectingProposal !== null}
        title={t('Từ chối gợi ý hệ số')}
        description={t('Chủ trại sẽ thấy lý do này.')}
        placeholder={t('Lý do từ chối')}
        submitLabel={t('Từ chối')}
        isSubmitting={rejectProposal.isPending}
        error={rejectProposal.error && !isAlreadyHandled(rejectProposal.error) ? getDecisionErrorMessage(rejectProposal.error) : null}
        onSubmit={note => rejectingProposal && handleReject(rejectingProposal, note)}
        onClose={() => setRejectingProposal(null)}
      />
    </>
  )
}
