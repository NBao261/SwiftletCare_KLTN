import { useState } from 'react'
import { useAcceptReview } from '@/hooks/expert-activity/useAcceptReview'
import { useApplyReviewProposal } from '@/hooks/expert-activity/useApplyReviewProposal'
import { useApproveProposal } from '@/hooks/expert-activity/useApproveProposal'
import { useRejectProposal } from '@/hooks/expert-activity/useRejectProposal'
import { useRejectReviewProposal } from '@/hooks/expert-activity/useRejectReviewProposal'
import { useRevertReview } from '@/hooks/expert-activity/useRevertReview'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'

// Câu lỗi khi duyệt (409 không hiện ở đây: việc đã có người xử lý, báo bằng Toast)
export function getDecisionErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    400: t('Giá trị cũ không còn hợp lệ, hãy chỉnh thêm thay vì hoàn nguyên'),
  })
}

// Câu lỗi khi áp đề xuất sửa thông số: 400 là số ngoài khoảng (ví dụ ngưỡng dưới không nhỏ hơn ngưỡng trên), 422 là chưa có số
export function getApplyErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    400: t('Giá trị không hợp lệ, kiểm lại các ô (ngưỡng dưới phải nhỏ hơn ngưỡng trên)'),
    422: t('Đề xuất này chưa có số, hãy nhập giá trị trước khi áp'),
  })
}

// 409: việc đã có người xử lý, danh sách đã tải lại và không còn mục này — bấm lại nút nào cũng chỉ trả 409
export const isAlreadyHandled = (error: unknown) => readApiError(error).status === 409

interface ReviewDecisionOptions {
  // Câu báo kết quả, màn hiện bằng Toast
  onDone: (message: string) => void
  // Lỗi khác 409 khi không có sheet để hiện câu lỗi (thẻ duyệt nhanh ở Trang chủ): màn báo bằng Toast
  onFailed?: (message: string) => void
}

// Các quyết định của chuyên gia trên một mục duyệt hoặc gợi ý hệ số (BR-22, EXPERT-FR-010/011), dùng chung cho sheet chi tiết
// (ReviewDecisionSheets) và thẻ duyệt nhanh ở Trang chủ. close: đóng nơi đang mở mục (sheet) khi xong hoặc khi việc đã có người xử lý
export function useReviewDecisions({ onDone, onFailed }: ReviewDecisionOptions) {
  const acceptReview = useAcceptReview()
  const revertReview = useRevertReview()
  const approveProposal = useApproveProposal()
  const rejectProposal = useRejectProposal()
  const applyReviewProposal = useApplyReviewProposal()
  const rejectReviewProposal = useRejectReviewProposal()
  // Gợi ý đang nhập lý do từ chối (từ chối bắt buộc có lý do); null là sheet lý do đóng
  const [rejectingProposal, setRejectingProposal] = useState<CoefficientProposal | null>(null)
  // Đề xuất sửa thông số đang nhập lý do bác
  const [rejectingReview, setRejectingReview] = useState<ParameterReview | null>(null)

  const handleError = (error: unknown, close?: () => void) => {
    if (isAlreadyHandled(error)) {
      acceptReview.reset()
      revertReview.reset()
      approveProposal.reset()
      applyReviewProposal.reset()
      close?.()
      onDone(t('Việc này đã được xử lý, danh sách đã cập nhật'))
      return
    }
    onFailed?.(getDecisionErrorMessage(error))
  }

  // Mỗi nút reset mutation của nút kia trước khi gọi: nơi hiện lỗi chỉ thấy lỗi của lần bấm cuối
  const accept = (target: ParameterReview, close?: () => void) => {
    revertReview.reset()
    acceptReview.mutate(target._id, {
      onSuccess: () => {
        close?.()
        onDone(t('Đã chấp thuận thay đổi, chủ trại sẽ được báo'))
      },
      onError: error => handleError(error, close),
    })
  }
  const revert = (target: ParameterReview, close?: () => void) => {
    acceptReview.reset()
    revertReview.mutate(target._id, {
      onSuccess: () => {
        close?.()
        onDone(t('Đã hoàn nguyên, giá trị cũ đang gửi xuống thiết bị'))
      },
      onError: error => handleError(error, close),
    })
  }
  const approve = (target: CoefficientProposal, close?: () => void) =>
    approveProposal.mutate(target._id, {
      onSuccess: () => {
        close?.()
        onDone(t('Đã duyệt gợi ý, hệ số mới đang gửi xuống bộ điều khiển'))
      },
      onError: error => handleError(error, close),
    })
  const startReject = (target: CoefficientProposal) => {
    rejectProposal.reset()
    setRejectingProposal(target)
  }
  const cancelReject = () => setRejectingProposal(null)
  const submitReject = (note: string) => {
    if (!rejectingProposal) return
    rejectProposal.mutate(
      { proposalId: rejectingProposal._id, note },
      {
        onSuccess: () => {
          setRejectingProposal(null)
          onDone(t('Đã từ chối gợi ý, chủ trại sẽ được báo'))
        },
        // Lỗi khác 409 hiện ngay trong sheet lý do
        onError: error => {
          if (!isAlreadyHandled(error)) return
          rejectProposal.reset()
          setRejectingProposal(null)
          onDone(t('Việc này đã được xử lý, danh sách đã cập nhật'))
        },
      },
    )
  }

  // Áp đề xuất sửa thông số (OPS-FR-010): values undefined là giữ số đề xuất
  const applyProposal = (target: ParameterReview, values: Record<string, number> | undefined, close?: () => void) =>
    applyReviewProposal.mutate(
      { reviewId: target._id, values },
      {
        onSuccess: () => {
          close?.()
          onDone(t('Đã áp đề xuất, người đề xuất sẽ được báo'))
        },
        onError: error => {
          if (isAlreadyHandled(error)) handleError(error, close)
          else onFailed?.(getApplyErrorMessage(error))
        },
      },
    )
  const startRejectReview = (target: ParameterReview) => {
    rejectReviewProposal.reset()
    setRejectingReview(target)
  }
  const cancelRejectReview = () => setRejectingReview(null)
  const submitRejectReview = (note: string) => {
    if (!rejectingReview) return
    rejectReviewProposal.mutate(
      { reviewId: rejectingReview._id, note },
      {
        onSuccess: () => {
          setRejectingReview(null)
          onDone(t('Đã bác đề xuất, người đề xuất sẽ thấy lý do'))
        },
        // Lỗi khác 409 hiện ngay trong sheet lý do
        onError: error => {
          if (!isAlreadyHandled(error)) return
          rejectReviewProposal.reset()
          setRejectingReview(null)
          onDone(t('Việc này đã được xử lý, danh sách đã cập nhật'))
        },
      },
    )
  }

  // Mục nào đang gửi: thẻ duyệt nhanh chỉ quay vòng tải trên đúng nút của đúng thẻ
  const pendingId =
    (acceptReview.isPending && acceptReview.variables) ||
    (revertReview.isPending && revertReview.variables) ||
    (approveProposal.isPending && approveProposal.variables) ||
    (applyReviewProposal.isPending && applyReviewProposal.variables?.reviewId) ||
    null

  return {
    acceptReview,
    revertReview,
    approveProposal,
    rejectProposal,
    rejectingProposal,
    applyReviewProposal,
    rejectReviewProposal,
    rejectingReview,
    pendingId,
    accept,
    revert,
    approve,
    startReject,
    cancelReject,
    submitReject,
    applyProposal,
    startRejectReview,
    cancelRejectReview,
    submitRejectReview,
  }
}

export type ReviewDecisions = ReturnType<typeof useReviewDecisions>
