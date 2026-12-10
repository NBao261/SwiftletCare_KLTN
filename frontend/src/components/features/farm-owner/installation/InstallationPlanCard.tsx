import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PlusIcon } from '@phosphor-icons/react'
import { Badge, Button, ConfirmModal, DataTable, ErrorNotice, LoadError, LoadingSkeleton, NoteActionModal, type BadgeTone, type DataTableColumn } from '@/components/ui'
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame'
import InstallationPlanFormModal from '@/components/features/farm-owner/installation/InstallationPlanFormModal'
import InstallationReceiveModal from '@/components/features/farm-owner/installation/InstallationReceiveModal'
import InstallationReportModal from '@/components/features/farm-owner/installation/InstallationReportModal'
import { canReceiveLine, canReportLine, planActions, planProgress, splitPlans, type PlanActor, type PlanZone } from '@/components/features/farm-owner/installation/installationPlan.utils'
import { installationDict, type InstallationKey } from '@/constants/installation.i18n'
import { NO_VALUE } from '@/constants/display'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useInstallationPlanActions, useInstallationPlans } from '@/hooks/shared/useInstallationPlans'
import { getApiErrorCode } from '@/lib/apiError'
import { formatStandardDate } from '@/lib/i18n'
import { useToastStore } from '@/stores/toastStore'
import type { InstallationLineState, InstallationPlan, InstallationPlanLine } from '@/types'

const STATE_TONE: Record<InstallationLineState, BadgeTone> = {
  PLANNED: 'neutral', ALLOCATED: 'neutral', RECEIVED: 'info', REPLACEMENT_REQUESTED: 'warning', INSTALLED: 'info', COMMISSIONED: 'positive',
}
const CANCEL_REASON_MAX_LENGTH = 1000

interface InstallationPlanCardProps {
  houseId: string
  zones: PlanZone[]
  actor: PlanActor
}

// Kế hoạch lắp đặt của nhà (FARM-FR-016…021): lập, gửi, nhận máy, báo thiếu hay hỏng, theo dõi từng máy tới khi vận hành
export default function InstallationPlanCard({ houseId, zones, actor }: InstallationPlanCardProps): JSX.Element {
  const { t } = useTranslation(installationDict)
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(state => state.push)
  const { data, isLoading, isError, error, refetch } = useInstallationPlans({ houseId })
  const { cancel, receive, submit } = useInstallationPlanActions()
  const { open, lastClosed } = useMemo(() => splitPlans(data ?? []), [data])
  const [showOld, setShowOld] = useState(false)
  const [formPlan, setFormPlan] = useState<InstallationPlan | null | undefined>(undefined)
  const [receivingId, setReceivingId] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<InstallationPlanLine | null>(null)
  const [reporting, setReporting] = useState<InstallationPlanLine | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const shown = open ?? (showOld ? lastClosed : null)

  // true khi thành công, để nơi gọi chỉ đóng popup lúc đó
  async function run(action: () => Promise<unknown>, done: InstallationKey): Promise<boolean> {
    setActionError(null)
    try {
      await action()
      push(t(done))
      return true
    } catch (runError) {
      setActionError(getApiErrorCode(runError) === 'ZONE_HAS_CONTROLLER' ? t('form.zoneTaken') : apiErrorMessage(runError))
      return false
    }
  }

  const columns: DataTableColumn<InstallationPlanLine>[] = [
    { key: 'kind', header: t('line.kind'), className: 'w-[16%]', render: line => t(`line.${line.kind}`) },
    { key: 'zone', header: t('line.zone'), className: 'w-[14%]', render: line => line.zone_name ?? NO_VALUE },
    { key: 'device', header: t('line.device'), className: 'w-[14%]', render: line => line.node?.device_id ?? line.device_id ?? NO_VALUE },
    {
      key: 'state', header: t('line.state'), className: 'w-[18%]',
      // Đã lắp rồi bị gỡ khỏi nhà: không còn vận hành dù dòng đã duyệt
      render: line => (line.node?.decommissioned_at
        ? <Badge tone="neutral">{t('line.removed')}</Badge>
        : <Badge tone={STATE_TONE[line.state]}>{t(`state.${line.state}`)}</Badge>),
    },
    {
      key: 'workOrder', header: t('line.workOrder'), className: 'w-[16%]',
      render: line => (line.work_order ? (
        <div className="flex flex-col gap-0.5 text-sm">
          <span>{t(`workOrder.${line.work_order.status}`)} · {t('line.photos', { n: line.work_order.photos })}</span>
          <Link to="/work-orders" state={{ workOrderId: line.work_order._id }} className="font-semibold text-charcoal underline">{t('action.openWorkOrder')}</Link>
        </div>
      ) : NO_VALUE),
    },
    {
      key: 'note', header: t('line.note'), className: 'w-[22%]',
      render: line => (
        <div className="flex flex-col items-start gap-1 text-sm">
          {line.problem && (
            <span className="text-orange-800">
              {t(`problem.${line.problem.kind}`)}{line.problem.device_id && ` · ${t('line.oldDevice', { device: line.problem.device_id })}`}{line.problem.note && `: ${line.problem.note}`}
            </span>
          )}
          {line.work_order && line.work_order.missing.length > 0 && <span className="text-warmGray">{t('line.missing', { items: line.work_order.missing.join(', ') })}</span>}
          {shown && canReceiveLine(line, shown.status) && (
            <Button size="sm" onClick={() => setConfirming(line)}>{t('action.received')}</Button>
          )}
          {shown && canReportLine(line, shown.status) && (
            <Button variant="secondary" size="sm" onClick={() => setReporting(line)}>{t('action.report')}</Button>
          )}
        </div>
      ),
    },
  ]

  const actions = shown ? planActions(shown.status, actor) : []
  const progress = shown ? planProgress(shown) : null

  return (
    <FarmFrame
      title={<>{t('card.title')}{shown && <Badge tone="neutral">{t(`status.${shown.status}`)}</Badge>}</>}
      help={t('card.help')}
      // Bọc <span>: chuỗi trần bị FarmFrame cắt còn một dòng trên điện thoại
      description={progress && progress.total > 0 ? <span>{t('card.progress', { done: progress.commissioned, total: progress.total })}</span> : undefined}
      action={(
        <div className="flex flex-wrap justify-end gap-2">
          {!open && actor === 'owner' && !isLoading && !isError && (
            <Button size="sm" onClick={() => setFormPlan(null)}>
              <PlusIcon size={14} weight="bold" />
              {t('card.create')}
            </Button>
          )}
          {open && actions.includes('receive') && <Button size="sm" onClick={() => setReceivingId(open._id)}>{t('action.receive')}</Button>}
          {open && actions.includes('edit') && (
            <Button variant="secondary" size="sm" onClick={() => setFormPlan(open)}>{t(open.return_reason ? 'action.editAndResend' : 'action.edit')}</Button>
          )}
          {open && actions.includes('submit') && (
            <Button size="sm" loading={submit.isPending} onClick={() => void run(() => submit.mutateAsync(open._id), 'form.submitted')}>{t('action.submit')}</Button>
          )}
          {open && actions.includes('cancel') && <Button variant="secondary" size="sm" onClick={() => setCancelling(true)}>{t('action.cancel')}</Button>}
        </div>
      )}
    >
      {isLoading && <LoadingSkeleton count={2} className="h-12 w-full" />}
      {isError && <LoadError title={t('card.loadError')} error={error} onRetry={refetch} />}
      {!isLoading && !isError && !open && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-warmGray">
          <span>{t('card.none')}</span>
          {lastClosed && (
            <>
              <span>{t('card.lastClosed', { status: t(`status.${lastClosed.status}`), date: formatStandardDate(lastClosed.commissioned_at ?? lastClosed.created_at) })}</span>
              <button type="button" className="font-semibold text-charcoal underline" onClick={() => setShowOld(value => !value)}>
                {t(showOld ? 'card.hideOld' : 'card.viewOld')}
              </button>
            </>
          )}
        </div>
      )}
      {shown?.status === 'DRAFT' && shown.return_reason && <ErrorNotice>{t('card.returned', { reason: shown.return_reason })}</ErrorNotice>}
      {shown?.status === 'CANCELLED' && shown.cancel_reason && <p className="text-sm text-warmGray">{t('card.cancelReason', { reason: shown.cancel_reason })}</p>}
      {actionError && <ErrorNotice>{actionError}</ErrorNotice>}
      {shown && (
        <DataTable
          columns={columns}
          rows={shown.devices}
          getRowKey={line => line._id}
          // Điện thoại: mỗi thiết bị một thẻ, trạng thái và nút thấy ngay, không phải vuốt ngang
          mobileCard={line => (
            <div className="flex flex-col gap-2 text-sm">
              {columns.map((column, index) => (column.key === 'note' ? (
                <div key={column.key}>{column.render(line, index)}</div>
              ) : (
                <div key={column.key} className="flex items-start justify-between gap-3">
                  <span className="label-caption shrink-0">{column.header}</span>
                  <div className="flex min-w-0 flex-col items-end text-right">{column.render(line, index)}</div>
                </div>
              )))}
            </div>
          )}
        />
      )}

      {formPlan !== undefined && <InstallationPlanFormModal houseId={houseId} zones={zones} plan={formPlan} onClose={() => setFormPlan(undefined)} />}
      <InstallationReceiveModal planId={receivingId} onClose={() => setReceivingId(null)} />
      <ConfirmModal
        open={confirming !== null && open !== null}
        title={t('receive.title')}
        description={t('receive.confirm', { device: confirming?.device_id ?? '' })}
        confirmLabel={t('action.received')}
        loading={receive.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (!open || !confirming?.device_id) return
          const deviceId = confirming.device_id
          void run(() => receive.mutateAsync({ id: open._id, deviceId }), 'receive.confirmed').then(isDone => { if (isDone) setConfirming(null) })
        }}
      />
      {open && <InstallationReportModal planId={open._id} line={reporting} onClose={() => setReporting(null)} />}
      <NoteActionModal
        open={cancelling && open !== null}
        onClose={() => setCancelling(false)}
        title={t('cancel.title')}
        label={t('cancel.label')}
        hint={t('cancel.hint')}
        submitLabel={t('action.cancel')}
        required
        maxLength={CANCEL_REASON_MAX_LENGTH}
        emptyMessage={t('cancel.empty')}
        danger
        loading={cancel.isPending}
        onSubmit={reason => {
          if (!open) return
          void run(() => cancel.mutateAsync({ id: open._id, reason }), 'cancel.done').then(isDone => { if (isDone) setCancelling(false) })
        }}
      />
    </FarmFrame>
  )
}
