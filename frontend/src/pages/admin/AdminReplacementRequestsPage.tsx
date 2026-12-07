// ADMIN: Yêu cầu thiết bị thay của phiếu công việc chờ thiết bị (OPS-FR-011), API /admin/replacement-requests
import { useState } from 'react'
import { Badge, Button, SectionCard } from '@/components/ui'
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable'
import LoadingSkeleton from '@/components/ui/LoadingSkeleton'
import LoadError from '@/components/ui/LoadError'
import Pagination from '@/components/ui/Pagination'
import StatusTabs from '@/components/common/StatusTabs'
import AllocateReplacementModal from '@/components/features/admin/replacement-requests/AllocateReplacementModal'
import { NO_VALUE } from '@/constants/display'
import { useReplacementRequests } from '@/hooks/admin/useReplacementRequests'
import { formatDateTime } from '@/lib/i18n'
import { t } from '@/i18n'
import type { ReplacementRequest, ReplacementRequestStatus } from '@/types'

// DataTable cố định 10 dòng
const PAGE_SIZE = 10

// Không hiện số đo hay cảnh báo môi trường của nhà (FARM-FR-009): chỉ nơi, loại thiết bị và thiết bị hỏng
export default function AdminReplacementRequestsPage() {
  const [status, setStatus] = useState<ReplacementRequestStatus>('OPEN')
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<ReplacementRequest | null>(null)
  const { records, total, limit, isLoading, isError, error, refetch } = useReplacementRequests({ status, page, limit: PAGE_SIZE })
  const { total: openTotal } = useReplacementRequests({ status: 'OPEN', page: 1, limit: 1 })

  const columns: DataTableColumn<ReplacementRequest>[] = [
    {
      key: 'place', header: 'Nơi', className: 'w-[22%]',
      render: r => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-charcoal">{r.house_name ?? NO_VALUE}</span>
          <span className="truncate text-small text-warmGray">{r.farm_name ?? NO_VALUE}</span>
        </div>
      ),
    },
    { key: 'kind', header: 'Loại', className: 'w-[14%]', render: r => <Badge tone="neutral">{t(r.kind === 'SENSOR' ? 'Bộ điều khiển' : 'Camera đếm chim')}</Badge> },
    {
      key: 'damaged', header: 'Thiết bị hỏng', className: 'w-[20%]',
      render: r => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-charcoal">{r.damaged_device_id ?? NO_VALUE}</span>
          {r.damaged_part && <span className="truncate text-small text-warmGray" title={r.damaged_part}>{r.damaged_part}</span>}
        </div>
      ),
    },
    { key: 'requested', header: 'Yêu cầu lúc', className: 'w-[14%] whitespace-nowrap', render: r => formatDateTime(r.requested_at) },
    status === 'OPEN'
      ? {
        key: 'actions', header: '', align: 'right', className: 'w-[30%]',
        render: r => <Button size="sm" onClick={() => setTarget(r)}>{t('Cấp thiết bị')}</Button>,
      }
      : {
        key: 'allocated', header: 'Thiết bị đã cấp', className: 'w-[30%]',
        // Cấp nhầm thiết bị: cấp lại trước khi nhận thì thay thiết bị đã cấp (api-spec allocate)
        render: r => (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-semibold text-charcoal">{r.allocated_device_id ?? NO_VALUE}</span>
              {r.allocated_at && <span className="text-small text-warmGray">{formatDateTime(r.allocated_at)}</span>}
            </div>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setTarget(r)}>{t('Đổi thiết bị')}</Button>
          </div>
        ),
      },
  ]

  function changeStatus(next: ReplacementRequestStatus) {
    setStatus(next)
    setPage(1)
  }

  return (
    <SectionCard
      description={t('Phiếu công việc chờ thiết bị thay, yêu cầu cũ nhất trước. Thiết bị đã cấp chờ Kỹ thuật viên nhận bằng mã trên nhãn.')}
      action={(
        <StatusTabs
          ariaLabel={t('Trạng thái yêu cầu thiết bị thay')}
          value={status}
          onChange={changeStatus}
          tabs={[
            { id: 'OPEN', label: t('Chờ cấp'), badge: openTotal },
            { id: 'ALLOCATED', label: t('Đã cấp') },
          ]}
        />
      )}
    >
      {isLoading && <LoadingSkeleton count={5} className="h-14 w-full" />}
      {isError && <LoadError title={t('Không tải được yêu cầu thiết bị thay')} error={error} onRetry={() => void refetch()} />}
      {!isLoading && !isError && (
        <div className="flex flex-col gap-3">
          <DataTable
            columns={columns}
            rows={records}
            getRowKey={r => r.work_order_id}
            minRows={total > limit ? PAGE_SIZE : 0}
            emptyMessage={status === 'OPEN' ? 'Không có yêu cầu thiết bị thay nào chờ cấp.' : 'Chưa có thiết bị nào đã cấp mà chờ nhận.'}
          />
          <Pagination page={page} limit={limit} total={total} onChange={setPage} variant="full" />
        </div>
      )}
      <AllocateReplacementModal request={target} onClose={() => setTarget(null)} />
    </SectionCard>
  )
}
