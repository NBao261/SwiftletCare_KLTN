// Cấp thiết bị thay: chọn một mục kho cùng loại, còn trong kho hoặc đã gỡ về
import { useEffect, useMemo, useState } from 'react'
import { Button, ErrorNotice, Modal, SearchInput } from '@/components/ui'
import LoadingSkeleton from '@/components/ui/LoadingSkeleton'
import LoadError from '@/components/ui/LoadError'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useDeviceStock } from '@/hooks/admin/useDeviceStock'
import { useAllocateReplacement } from '@/hooks/admin/useReplacementRequests'
import { cn } from '@/lib/cn'
import { useToastStore } from '@/stores/toastStore'
import { t } from '@/i18n'
import type { ReplacementRequest, StockStatus } from '@/types'

// Mục đang dùng hay đã thu hồi không cấp được; backend còn kiểm thiết bị đã cấp cho phiếu hoặc kế hoạch khác (409)
const ALLOCATABLE: StockStatus[] = ['IN_STOCK', 'RELEASED']

export default function AllocateReplacementModal({ request, onClose }: { request: ReplacementRequest | null; onClose: () => void }) {
  const { data: stock, isLoading, isError, error, refetch } = useDeviceStock()
  const allocate = useAllocateReplacement()
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(s => s.push)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Popup không unmount giữa các lần mở: xoá lựa chọn cũ mỗi lần mở
  useEffect(() => {
    if (!request) return
    setSearch('')
    setSelectedId(null)
    setSubmitError(null)
  }, [request])

  const candidates = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (stock ?? []).filter(device =>
      device.kind === request?.kind
      && ALLOCATABLE.includes(device.stock_status)
      && (!term || device.device_id.toLowerCase().includes(term)))
  }, [stock, request?.kind, search])

  function submit() {
    if (!request || !selectedId) return
    allocate.mutate({ workOrderId: request.work_order_id, provisionedDeviceId: selectedId }, {
      onSuccess: () => { push(t('Đã cấp thiết bị thay')); onClose() },
      onError: err => setSubmitError(apiErrorMessage(err, t('Không cấp được thiết bị này. Chọn thiết bị khác.'))),
    })
  }

  const kindLabel = request?.kind === 'CAMERA' ? t('Camera đếm chim') : t('Bộ điều khiển')

  return (
    <Modal open={Boolean(request)} onClose={onClose} title={t('Cấp thiết bị thay')}>
      <div className="flex flex-col gap-4">
        <p className="text-small text-graphite">
          {[request?.farm_name, request?.house_name].filter(Boolean).join(' · ')} · {kindLabel}
          {request?.damaged_part && <> · {t('Hỏng: {{part}}', { part: request.damaged_part })}</>}
        </p>
        <SearchInput value={search} onChange={setSearch} placeholder={t('Tìm theo mã nhãn')} aria-label={t('Tìm theo mã nhãn')} />
        {isLoading && <LoadingSkeleton count={3} className="h-11 w-full" />}
        {isError && <LoadError title={t('Không tải được kho thiết bị')} error={error} onRetry={() => void refetch()} />}
        {!isLoading && !isError && (candidates.length === 0 ? (
          <p className="rounded-xl bg-warmGray/5 px-3 py-4 text-center text-small text-warmGray">{t('Kho không còn thiết bị cùng loại để cấp')}</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto" role="radiogroup" aria-label={t('Thiết bị trong kho')}>
            {candidates.map(device => (
              <li key={device._id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedId === device._id}
                  onClick={() => { setSelectedId(device._id); setSubmitError(null) }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm',
                    selectedId === device._id ? 'border-charcoal bg-warmGray/10 font-semibold' : 'border-warmGray/20 hover:bg-warmGray/5',
                  )}
                >
                  <span className="text-charcoal">{device.device_id}</span>
                  <span className="text-small text-warmGray">{device.stock_status === 'RELEASED' ? t('Đã gỡ về kho') : t('Trong kho')}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
        {submitError && <ErrorNotice>{submitError}</ErrorNotice>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={allocate.isPending}>{t('Huỷ')}</Button>
          <Button type="button" onClick={submit} disabled={!selectedId} loading={allocate.isPending}>{t('Cấp thiết bị')}</Button>
        </div>
      </div>
    </Modal>
  )
}
