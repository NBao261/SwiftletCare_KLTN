// lịch sử đổi vòng đếm của 1 camera (ai vẽ, vai trò, thời điểm, số vòng); lọc theo thao tác và người sửa, xếp theo thời gian (mặc định mới nhất trước), 5 lần mỗi trang
import { useMemo, useState } from 'react'
import EmptyState from '@/components/ui/EmptyState'
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable'
import Pagination from '@/components/ui/Pagination'
import SelectMenu, { type SelectMenuOption } from '@/components/ui/SelectMenu'
import SortChips, { type SortChipField } from '@/components/ui/SortChips'
import ClearFiltersButton from '@/components/ui/ClearFiltersButton'
import { ROLE_LABEL } from '@/constants/roles'
import type { CameraNode, Role, SortDirection } from '@/types'
import { formatDateTime } from '@/lib/i18n'
import { t } from '@/i18n'
import { ringList } from '@/components/common/countingRing.utils'

const PAGE_SIZE = 5
// Mặc định mới nhất trước
const DEFAULT_SORT_DIR: SortDirection = 'desc'

type SortKey = 'changed_at'
const SORT_FIELDS: SortChipField<SortKey>[] = [{ key: 'changed_at', label: 'Thời gian' }]

type Action = 'draw' | 'redraw' | 'delete'
type ActionFilter = Action | 'all'
const ACTION_LABEL: Record<Action, string> = { draw: 'Vẽ vòng đếm', redraw: 'Vẽ lại vòng đếm', delete: 'Xoá vòng đếm' }

// Thao tác của một lần sửa: xoá hết vòng, vẽ lại khi trước đó đã có vòng, còn lại là vẽ mới
function getAction(ringsBefore: number, ringsAfter: number): Action {
  if (ringsAfter === 0) return 'delete'
  if (ringsBefore > 0) return 'redraw'
  return 'draw'
}

interface Props {
  camera: CameraNode
}

type HistoryEntry = NonNullable<CameraNode['counting_ring_history']>[number]
interface HistoryRow {
  entry: HistoryEntry
  index: number
  action: Action
  rings: number
  time: number
}

export default function CountingRingHistory({ camera }: Props) {
  const [sortDir, setSortDir] = useState<SortDirection>(DEFAULT_SORT_DIR)
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all')
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [page, setPage] = useState(1)
  const history = useMemo(() => camera.counting_ring_history ?? [], [camera.counting_ring_history])

  // Mỗi lần sửa tính sẵn thao tác, số vòng và thời điểm một lần
  const rows = useMemo<HistoryRow[]>(() => history.map((entry, index) => {
    const before = ringList(entry.old_value).length
    const after = ringList(entry.new_value).length
    return { entry, index, action: getAction(before, after), rings: after, time: Date.parse(entry.changed_at) }
  }), [history])

  // Vai trò chỉ gồm những vai trò có trong lịch sử của camera này
  const roleOptions = useMemo<SelectMenuOption<string>[]>(() => {
    const roles = [...new Set(rows.map(row => row.entry.changed_by_role))]
    return [
      { value: 'all', label: t('Mọi người sửa') },
      ...roles.map(role => ({ value: role, label: ROLE_LABEL[role as Role] ?? role })),
    ]
  }, [rows])

  // Lọc rồi xếp; giữ thứ tự gốc cho các lần sửa cùng thời điểm
  const visible = useMemo(() => {
    const filtered = rows.filter(row => (actionFilter === 'all' || row.action === actionFilter) && (roleFilter === 'all' || row.entry.changed_by_role === roleFilter))
    return filtered.sort((firstRow, secondRow) => (sortDir === 'asc' ? firstRow.time - secondRow.time : secondRow.time - firstRow.time) || firstRow.index - secondRow.index)
  }, [rows, actionFilter, roleFilter, sortDir])

  if (history.length === 0) {
    return <EmptyState title={t('Chưa có thay đổi vòng đếm nào.')} />
  }

  const columns: DataTableColumn<HistoryRow>[] = [
    { key: 'action', header: t('Thao tác'), render: row => <span className="text-sm font-semibold text-charcoal">{t(ACTION_LABEL[row.action])}</span> },
    {
      key: 'rings',
      header: t('Số vòng'),
      render: row => <span className="text-sm text-charcoal">{row.rings > 0 ? t('{{n}} vòng', { n: row.rings }) : t('Vòng mặc định')}</span>,
    },
    { key: 'role', header: t('Người sửa'), render: row => <span className="text-sm text-charcoal">{ROLE_LABEL[row.entry.changed_by_role as Role] ?? row.entry.changed_by_role}</span> },
    { key: 'time', header: t('Lúc sửa'), className: 'whitespace-nowrap', render: row => <span className="text-sm text-charcoal">{formatDateTime(row.entry.changed_at)}</span> },
  ]

  // Đếm cả chiều sắp xếp khác mặc định: Huỷ lọc đưa mọi thứ về mặc định
  const sortChanged = sortDir !== DEFAULT_SORT_DIR
  const changedFilters = (actionFilter !== 'all' ? 1 : 0) + (roleFilter !== 'all' ? 1 : 0) + (sortChanged ? 1 : 0)
  const shown = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const toggleSort = () => {
    setSortDir(current => (current === 'desc' ? 'asc' : 'desc'))
    setPage(1)
  }
  const clearFilters = () => {
    setActionFilter('all')
    setRoleFilter('all')
    setSortDir(DEFAULT_SORT_DIR)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SelectMenu
          ariaLabel={t('Lọc theo thao tác')}
          value={actionFilter}
          onChange={value => { setActionFilter(value); setPage(1) }}
          options={[
            { value: 'all', label: t('Mọi thao tác') },
            ...(Object.keys(ACTION_LABEL) as Action[]).map(action => ({ value: action, label: t(ACTION_LABEL[action]) })),
          ]}
        />
        <SelectMenu
          ariaLabel={t('Lọc theo người sửa')}
          value={roleFilter}
          onChange={value => { setRoleFilter(value); setPage(1) }}
          options={roleOptions}
        />
        <SortChips fields={SORT_FIELDS} sortBy="changed_at" sortDir={sortDir} onChange={toggleSort} changed={sortChanged} />
        {/* Huỷ lọc ở cuối hàng */}
        {changedFilters > 0 && <ClearFiltersButton count={changedFilters} onClick={clearFilters} />}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-warmGray">{t('Không có lần sửa nào khớp bộ lọc')}</p>
        </div>
      ) : (
        // Bảng chuẩn của hệ thống: bốn cột trải đều khung (như bảng lịch sử lịch đếm chim)
        <DataTable columns={columns} rows={shown} getRowKey={row => `${row.entry.changed_at}-${row.index}`} />
      )}
      <Pagination page={page} limit={PAGE_SIZE} total={visible.length} onChange={setPage} variant="full" />
    </div>
  )
}
