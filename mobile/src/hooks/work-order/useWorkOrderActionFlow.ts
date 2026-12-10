import { useState } from 'react'
import { Alert as NativeAlert } from 'react-native'
import { useApproveWorkOrder } from '@/hooks/work-order/useApproveWorkOrder'
import { useStartWorkOrder } from '@/hooks/work-order/useStartWorkOrder'
import type { WorkOrder } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'
import { getWorkOrderTitle, isApprovalUnverified, type WorkOrderAction } from '@/utils/workOrder.utils'

// Thao tác cần một bảng: báo xong, mở lại, huỷ (nhập lý do), giao lại (chọn thợ), hoặc bảng ⋯ các thao tác phụ
export type WorkOrderSheetKind = Exclude<WorkOrderAction, 'start' | 'approve'> | 'menu'

export interface WorkOrderSheetRequest {
  kind: WorkOrderSheetKind
  workOrder: WorkOrder
  // Thao tác trong bảng ⋯
  menuActions: WorkOrderAction[]
  // Mỗi lần mở một key mới để ô nhập bắt đầu trống
  key: number
}

// Lỗi khi quyết định trên phiếu: 409 là phiếu vừa đổi trạng thái (hook đã tải lại)
export function getWorkOrderDecisionError(error: unknown): string {
  return getSettingsErrorMessage(error, { 409: t('Phiếu công việc đã đổi trạng thái, đã tải lại') })
}

// Luồng thao tác trên một phiếu, dùng chung cho danh sách và chi tiết như web: bắt đầu và duyệt hỏi lại rồi gửi ngay (duyệt đóng cả
// cảnh báo; chưa kiểm được bằng dữ liệu thì nhắc kiểm tại nhà, BR-41); các thao tác cần nhập hay chọn mở bảng ở WorkOrderActionSheets
export function useWorkOrderActionFlow(onMessage: (message: string) => void) {
  const startWorkOrder = useStartWorkOrder()
  const approveWorkOrder = useApproveWorkOrder()
  const [sheet, setSheet] = useState<WorkOrderSheetRequest | null>(null)

  const openSheet = (kind: WorkOrderSheetKind, workOrder: WorkOrder, menuActions: WorkOrderAction[] = []) =>
    setSheet(current => ({ kind, workOrder, menuActions, key: (current?.key ?? 0) + 1 }))

  const confirmStart = (workOrder: WorkOrder) =>
    NativeAlert.alert(t('Bắt đầu làm?'), getWorkOrderTitle(workOrder), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Bắt đầu làm'),
        onPress: () =>
          startWorkOrder.mutate(workOrder._id, {
            onSuccess: () => onMessage(t('Đã bắt đầu làm')),
            onError: error => {
              // Hook đã tải lại phiếu khi gặp 409; ở đây chỉ báo
              if (readApiError(error).status === 409) {
                onMessage(t('Phiếu công việc đã đổi trạng thái, đã tải lại'))
                return
              }
              NativeAlert.alert(
                t('Không bắt đầu được'),
                getSettingsErrorMessage(error, { 403: t('Chỉ kỹ thuật viên được giao nhà này hoặc chủ trại mới làm được') }),
              )
            },
          }),
      },
    ])

  const confirmApprove = (workOrder: WorkOrder) =>
    NativeAlert.alert(
      t('Duyệt phiếu công việc?'),
      workOrder.kind === 'INSTALLATION'
        ? t('Thiết bị đã đủ điều kiện vận hành. Duyệt là đưa thiết bị vào vận hành và đóng phiếu lắp đặt.')
        : isApprovalUnverified(workOrder)
          ? t('Dữ liệu chưa xác nhận sự cố đã hết. Chỉ duyệt khi bạn đã kiểm tại nhà. Duyệt xong phiếu và cảnh báo gắn kèm được đóng.')
          : t('Duyệt xong phiếu và cảnh báo gắn kèm được đóng.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Duyệt và đóng'),
          onPress: () =>
            approveWorkOrder.mutate(workOrder._id, {
              onSuccess: () => onMessage(t('Đã duyệt phiếu công việc')),
              onError: error => NativeAlert.alert(t('Không duyệt được'), getWorkOrderDecisionError(error)),
            }),
        },
      ],
    )

  return {
    sheet,
    closeSheet: () => setSheet(null),
    onMessage,
    // Mở bảng ⋯ với các thao tác phụ của phiếu
    openMenu: (workOrder: WorkOrder, menuActions: WorkOrderAction[]) => openSheet('menu', workOrder, menuActions),
    request: (action: WorkOrderAction, workOrder: WorkOrder) => {
      if (action === 'start') confirmStart(workOrder)
      else if (action === 'approve') confirmApprove(workOrder)
      else openSheet(action, workOrder)
    },
    isPending: (action: WorkOrderAction) =>
      (action === 'start' && startWorkOrder.isPending) || (action === 'approve' && approveWorkOrder.isPending),
  }
}

export type WorkOrderActionFlow = ReturnType<typeof useWorkOrderActionFlow>
