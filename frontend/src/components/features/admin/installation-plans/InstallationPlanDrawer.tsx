// Chi tiết kế hoạch lắp đặt cho Quản trị viên: cấp thiết bị từ kho cho từng dòng, trả kế hoạch về Chủ nhà yến
import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, ErrorNotice, NoteActionModal, Select } from '@/components/ui'
import { Drawer } from '@/components/ui/Drawer'
import { installationLineStateDict, installationPlanStatusDict, installationProblemDict } from '@/constants/enumLabels.i18n'
import { NO_VALUE } from '@/constants/display'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useDeviceStock } from '@/hooks/admin/useDeviceStock'
import { useInstallationPlanActions } from '@/hooks/shared/useInstallationPlans'
import { formatDateTime } from '@/lib/i18n'
import { useLanguageStore } from '@/stores/languageStore'
import { useToastStore } from '@/stores/toastStore'
import { t } from '@/i18n'
import type { InstallationLineState, InstallationPlan, StockStatus } from '@/types'

// Dòng còn cần thiết bị: chưa cấp, hoặc thiết bị bị báo thiếu hay hỏng
const NEEDS_DEVICE: InstallationLineState[] = ['PLANNED', 'REPLACEMENT_REQUESTED']
// Mục đang dùng hay đã thu hồi không cấp được; backend kiểm phần còn lại (409)
const ALLOCATABLE: StockStatus[] = ['IN_STOCK', 'RELEASED']
// Kế hoạch còn nhận cấp thiết bị
const ALLOCATING_STATUSES: InstallationPlan['status'][] = ['SUBMITTED', 'ALLOCATED', 'INSTALLING']

export default function InstallationPlanDrawer({ plan, onClose }: { plan: InstallationPlan | null; onClose: () => void }) {
  const lang = useLanguageStore(s => s.lang)
  const { data: stock } = useDeviceStock()
  const { allocate, returnPlan } = useInstallationPlanActions()
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(s => s.push)
  // index dòng → _id mục kho đã chọn
  const [chosen, setChosen] = useState<Record<number, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [returning, setReturning] = useState(false)

  // Mở kế hoạch khác thì bỏ lựa chọn cũ
  useEffect(() => {
    setChosen({})
    setError(null)
  }, [plan?._id])

  const canAllocate = Boolean(plan && ALLOCATING_STATUSES.includes(plan.status))
  // Kho vẫn báo IN_STOCK với thiết bị đã cấp cho kế hoạch này: bỏ các thiết bị đó (backend trả 409)
  const available = useMemo(() => {
    const allocated = new Set((plan?.devices ?? []).map(line => line.provisioned_device_id).filter(Boolean))
    return (stock ?? []).filter(device => ALLOCATABLE.includes(device.stock_status) && !allocated.has(device._id))
  }, [stock, plan])
  const items = Object.entries(chosen).map(([index, id]) => ({ index: Number(index), provisioned_device_id: id }))

  function save() {
    if (!plan || items.length === 0) return
    allocate.mutate({ id: plan._id, items }, {
      onSuccess: () => { push(t('Đã cấp thiết bị cho kế hoạch')); setChosen({}); setError(null) },
      onError: err => setError(apiErrorMessage(err, t('Không cấp được thiết bị. Kiểm tra lại các thiết bị đã chọn.'))),
    })
  }

  return (
    <Drawer
      open={Boolean(plan)}
      onClose={onClose}
      size="lg"
      title={plan ? `${plan.house_name ?? NO_VALUE} · ${plan.farm_name ?? NO_VALUE}` : ''}
      footer={plan && (
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {plan.status === 'SUBMITTED' && (
            <Button variant="secondary" onClick={() => setReturning(true)} disabled={allocate.isPending}>{t('Trả về')}</Button>
          )}
          {canAllocate && (
            <Button onClick={save} disabled={items.length === 0} loading={allocate.isPending}>{t('Lưu cấp thiết bị')}</Button>
          )}
        </div>
      )}
    >
      {plan && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-small text-warmGray">
            <Badge tone="neutral">{installationPlanStatusDict[lang][plan.status]}</Badge>
            {plan.submitted_at && <span>{t('Gửi lúc {{time}}', { time: formatDateTime(plan.submitted_at) })}</span>}
          </div>
          {plan.note && <p className="rounded-xl bg-warmGray/5 px-3 py-2 text-small text-graphite">{plan.note}</p>}

          <ul className="flex flex-col divide-y divide-warmGray/10 rounded-xl border border-warmGray/15">
            {plan.devices.map(line => {
              const needsDevice = canAllocate && NEEDS_DEVICE.includes(line.state)
              // Thiết bị đã chọn ở dòng khác không hiện lại ở dòng này
              const takenElsewhere = new Set(Object.entries(chosen).filter(([index]) => Number(index) !== line.index).map(([, id]) => id))
              const options = available.filter(device => device.kind === line.kind && !takenElsewhere.has(device._id))
              return (
                <li key={line._id} className="flex flex-col gap-2 px-3 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-charcoal">
                      {t(line.kind === 'SENSOR' ? 'Bộ điều khiển' : 'Camera đếm chim')}
                      {line.zone_name && <span className="font-normal text-warmGray"> · {line.zone_name}</span>}
                    </span>
                    <Badge tone={line.state === 'REPLACEMENT_REQUESTED' ? 'warning' : 'neutral'}>
                      {line.node?.decommissioned_at ? t('Đã gỡ khỏi nhà') : installationLineStateDict[lang][line.state]}
                    </Badge>
                  </div>
                  {line.device_id && <span className="text-small text-graphite">{t('Thiết bị đã cấp: {{id}}', { id: line.device_id })}</span>}
                  {line.problem && (
                    <p className="rounded-lg bg-safetyOrange/10 px-3 py-2 text-small text-graphite">
                      {installationProblemDict[lang][line.problem.kind]}
                      {line.problem.device_id && <> · {line.problem.device_id}</>}
                      {line.problem.note && <> · {line.problem.note}</>}
                    </p>
                  )}
                  {needsDevice && (
                    <Select
                      aria-label={t('Chọn thiết bị trong kho')}
                      value={chosen[line.index] ?? ''}
                      onChange={event => {
                        const value = event.target.value
                        setChosen(previous => {
                          const next = { ...previous }
                          if (value) next[line.index] = value
                          else delete next[line.index]
                          return next
                        })
                        setError(null)
                      }}
                    >
                      <option value="">{options.length > 0 ? t('Chọn thiết bị trong kho') : t('Kho không còn thiết bị cùng loại để cấp')}</option>
                      {options.map(device => <option key={device._id} value={device._id}>{device.device_id}</option>)}
                    </Select>
                  )}
                </li>
              )
            })}
          </ul>
          {error && <ErrorNotice>{error}</ErrorNotice>}
        </div>
      )}

      <NoteActionModal
        open={returning}
        onClose={() => setReturning(false)}
        title={t('Trả kế hoạch về Chủ nhà yến')}
        label={t('Lý do trả về')}
        hint={t('Chủ nhà yến thấy lý do này để sửa rồi gửi lại.')}
        submitLabel={t('Trả về')}
        required
        minLength={1}
        maxLength={1000}
        emptyMessage={t('Ghi lý do trả về.')}
        loading={returnPlan.isPending}
        onSubmit={reason => {
          if (!plan) return
          returnPlan.mutate({ id: plan._id, reason }, {
            onSuccess: () => { push(t('Đã trả kế hoạch về Chủ nhà yến')); setReturning(false); onClose() },
            onError: err => push(apiErrorMessage(err, t('Không trả về được. Thử lại.')), 'error'),
          })
        }}
      />
    </Drawer>
  )
}
