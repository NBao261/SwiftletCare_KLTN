import { Alert as NativeAlert } from 'react-native'
import {
  ArrowCounterClockwiseIcon,
  ArrowsLeftRightIcon,
  CheckCircleIcon,
  PlayIcon,
  XCircleIcon,
  type Icon,
} from 'phosphor-react-native'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { ActionMenuSheet } from '@/components/farm/ActionMenuSheet'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { WorkOrderDoneSheet } from '@/components/work-order/WorkOrderDoneSheet'
import { Text } from '@/components/ui/text'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import { useCancelWorkOrder } from '@/hooks/work-order/useCancelWorkOrder'
import { useReassignWorkOrder } from '@/hooks/work-order/useReassignWorkOrder'
import { useReopenWorkOrder } from '@/hooks/work-order/useReopenWorkOrder'
import { getWorkOrderDecisionError, type WorkOrderActionFlow } from '@/hooks/work-order/useWorkOrderActionFlow'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getHouseTechnicianNames } from '@/utils/farm.utils'
import { t } from '@/utils/i18n.utils'
import { getReassignCandidates, getWorkOrderTitle, type WorkOrderAction } from '@/utils/workOrder.utils'

// Dòng của bảng ⋯: biểu tượng, tên, câu giải thích
const MENU_ITEMS: Record<WorkOrderAction, { icon: Icon; label: string; caption: string }> = {
  start: { icon: PlayIcon, label: 'Bắt đầu làm', caption: 'Phiếu chuyển sang Đang làm dưới tên bạn' },
  done: { icon: CheckCircleIcon, label: 'Báo xong', caption: 'Ghi nguyên nhân, việc đã làm và ảnh' },
  approve: { icon: CheckCircleIcon, label: 'Duyệt và đóng', caption: 'Đóng phiếu và cảnh báo gắn kèm' },
  reopen: { icon: ArrowCounterClockwiseIcon, label: 'Mở lại', caption: 'Ghi điều chưa đạt; phiếu về Đang làm' },
  reassign: { icon: ArrowsLeftRightIcon, label: 'Giao lại', caption: 'Chọn kỹ thuật viên khác của nhà' },
  cancel: { icon: XCircleIcon, label: 'Huỷ phiếu công việc', caption: 'Ghi lý do; phiếu đóng lại, không làm nữa' },
}

interface WorkOrderActionSheetsProps {
  flow: WorkOrderActionFlow
}

// Các bảng của luồng thao tác trên phiếu (useWorkOrderActionFlow): bảng ⋯, báo xong, mở lại hoặc huỷ kèm lý do, giao lại cho kỹ
// thuật viên khác của nhà. Đặt một lần ở màn danh sách và màn chi tiết
export function WorkOrderActionSheets({ flow }: WorkOrderActionSheetsProps) {
  const palette = usePalette()
  const { sheet, closeSheet, onMessage } = flow
  const workOrder = sheet?.workOrder ?? null
  const reopenWorkOrder = useReopenWorkOrder()
  const cancelWorkOrder = useCancelWorkOrder()
  const reassignWorkOrder = useReassignWorkOrder()
  const { houseById } = useZoneDirectory()
  // Tên kỹ thuật viên lấy từ thành viên farm; chỉ tải khi mở bảng giao lại
  const farmQuery = useFarmDetail(sheet?.kind === 'reassign' && workOrder ? workOrder.farm_id : '')
  const house = workOrder ? houseById.get(workOrder.house_id) : undefined
  const candidates =
    house && workOrder
      ? getReassignCandidates(getHouseTechnicianNames(house, farmQuery.data?.data.members ?? []), workOrder.assignee?._id)
      : []
  const isReason = sheet?.kind === 'reopen' || sheet?.kind === 'cancel'
  const reasonMutation = sheet?.kind === 'reopen' ? reopenWorkOrder : cancelWorkOrder

  const submitReason = (reason: string) => {
    if (!sheet || !workOrder) return
    const onSuccess = () => {
      closeSheet()
      onMessage(sheet.kind === 'reopen' ? t('Đã mở lại phiếu công việc') : t('Đã huỷ phiếu công việc'))
    }
    if (sheet.kind === 'reopen') reopenWorkOrder.mutate({ workOrderId: workOrder._id, note: reason }, { onSuccess })
    else cancelWorkOrder.mutate({ workOrderId: workOrder._id, reason }, { onSuccess })
  }

  const reassign = (assigneeId: string) => {
    if (!workOrder) return
    closeSheet()
    reassignWorkOrder.mutate(
      { workOrderId: workOrder._id, assigneeId },
      {
        onSuccess: () => onMessage(t('Đã giao lại phiếu công việc')),
        onError: error =>
          NativeAlert.alert(
            t('Không giao lại được'),
            getSettingsErrorMessage(error, {
              400: t('Người nhận phải là kỹ thuật viên đang được giao nhà này'),
              409: t('Phiếu công việc đã đổi trạng thái, đã tải lại'),
            }),
          ),
      },
    )
  }

  return (
    <>
      <ActionMenuSheet
        visible={sheet?.kind === 'menu'}
        title={workOrder ? getWorkOrderTitle(workOrder) : ''}
        actions={(sheet?.menuActions ?? []).map(action => ({
          icon: MENU_ITEMS[action].icon,
          label: t(MENU_ITEMS[action].label),
          caption: t(MENU_ITEMS[action].caption),
          onPress: () => {
            if (!workOrder) return
            // Bỏ lỗi của lần trước để bảng mới không hiện dòng lỗi cũ
            reopenWorkOrder.reset()
            cancelWorkOrder.reset()
            flow.request(action, workOrder)
          },
        }))}
        onClose={closeSheet}
      />
      {sheet?.kind === 'done' && (
        <WorkOrderDoneSheet
          workOrder={workOrder}
          onClose={closeSheet}
          onDone={message => {
            closeSheet()
            onMessage(message)
          }}
        />
      )}
      {isReason && sheet && (
        <ReasonSheet
          key={sheet.key}
          visible
          title={sheet.kind === 'reopen' ? t('Mở lại phiếu công việc') : t('Huỷ phiếu công việc')}
          description={
            sheet.kind === 'reopen'
              ? t('Ghi điều chưa đạt để kỹ thuật viên làm tiếp; phiếu về trạng thái Đang làm.')
              : t('Ghi lý do huỷ; phiếu đóng lại và không làm nữa.')
          }
          placeholder={sheet.kind === 'reopen' ? t('Ghi chú mở lại') : t('Lý do huỷ')}
          submitLabel={sheet.kind === 'reopen' ? t('Mở lại') : t('Huỷ phiếu')}
          isSubmitting={reasonMutation.isPending}
          error={reasonMutation.error ? getWorkOrderDecisionError(reasonMutation.error) : null}
          onSubmit={submitReason}
          onClose={closeSheet}
        />
      )}
      <OptionSheet
        visible={sheet?.kind === 'reassign'}
        title={t('Giao lại cho')}
        options={candidates.map(technician => ({
          id: technician.userId,
          label: technician.name,
          caption: technician.isPrimary ? t('Kỹ thuật viên chính') : undefined,
        }))}
        header={
          !farmQuery.isLoading && candidates.length === 0 ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Nhà chưa có kỹ thuật viên khác để giao. Giao kỹ thuật viên cho nhà ở Cài đặt trang trại.')}
            </Text>
          ) : undefined
        }
        onSelect={reassign}
        onClose={closeSheet}
      />
    </>
  )
}
