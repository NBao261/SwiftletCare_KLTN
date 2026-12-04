import { useMemo, useState } from 'react';

import { Button, ClearFiltersButton, DataTable, EmptyState, LoadingSkeleton, Pagination, SelectMenu, SortChips, type DataTableColumn } from '@/components/ui';
import SimulatedBadge from '@/components/common/SimulatedBadge';
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame';
import { OVERRIDE_HISTORY_LIMIT } from '@/components/features/farm-owner/analytics/analytics.constants';
import { analyticsDict } from '@/constants/analytics.i18n';
import { NO_VALUE } from '@/constants/display';
import { roleDict } from '@/constants/enumLabels.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useZoneRelayOverrides } from '@/hooks/farm-owner/useAnalytics';
import { useSensorNodes } from '@/hooks/shared/useDevices';
import { cn } from '@/lib/cn';
import type { RelayOverrideLog, Role, SortDirection } from '@/types';

// Dưới độ rộng này bảng cuộn ngang thay vì bóp 4 cột
const TABLE_MIN_WIDTH = 560;

// Huy hiệu cùng cỡ badge chung (FE_Design 1.1)
const BADGE_CLASS = 'inline-flex items-center rounded-full px-2.5 py-0.5 text-small font-semibold';

// Bộ lọc: thiết bị, lệnh bật/tắt, còn đang giữ hay đã kết thúc; mặc định mới nhất trước
type RelayFilter = RelayOverrideLog['relay'] | 'all';
type CommandFilter = 'on' | 'off' | 'all';
type StateFilter = 'active' | 'ended' | 'all';
const RELAYS: RelayOverrideLog['relay'][] = ['misting', 'ventilation', 'speaker'];
const DEFAULT_SORT_DIR: SortDirection = 'desc';
const PAGE_SIZE = 5;

interface RelayOverrideHistoryCardProps {
  // 1 Zone, hoặc mọi Zone trong phạm vi đang lọc
  zoneIds: string[];
  className?: string;
}

// Lịch sử can thiệp tay của các thiết bị trong Zone, nguồn tính tỷ lệ thời gian tự động
export default function RelayOverrideHistoryCard({ zoneIds, className }: RelayOverrideHistoryCardProps): JSX.Element {
  const { t, dateTime, hourMinute } = useTranslation(analyticsDict);
  const { t: translateRole } = useTranslation(roleDict);
  const { data: allNodes, isLoading: isLoadingNodes, isError: isNodesError, refetch: refetchNodes } = useSensorNodes();
  // Thiết bị thuộc các Zone trong phạm vi
  const nodes = useMemo(() => {
    const zoneIdSet = new Set(zoneIds);
    return (allNodes ?? []).filter(node => zoneIdSet.has(node.zone_id));
  }, [allNodes, zoneIds]);
  const nodeIds = useMemo(() => nodes.map(node => node._id), [nodes]);
  const nodeById = useMemo(() => new Map(nodes.map(node => [node._id, node])), [nodes]);
  const overrides = useZoneRelayOverrides(nodeIds, OVERRIDE_HISTORY_LIMIT);
  const [relayFilter, setRelayFilter] = useState<RelayFilter>('all');
  const [commandFilter, setCommandFilter] = useState<CommandFilter>('all');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [sortDir, setSortDir] = useState<SortDirection>(DEFAULT_SORT_DIR);
  const [page, setPage] = useState(1);

  // Lọc rồi xếp theo lúc bắt đầu, trên các lần gần nhất đã tải
  const visibleLogs = useMemo(() => {
    const filtered = overrides.logs.filter(log => (relayFilter === 'all' || log.relay === relayFilter)
      && (commandFilter === 'all' || log.state === (commandFilter === 'on'))
      && (stateFilter === 'all' || (stateFilter === 'active') === !log.ended_at));
    // Tính thời điểm bắt đầu một lần cho mỗi dòng rồi mới so sánh
    const startTime = new Map(filtered.map(log => [log._id, Date.parse(log.started_at)]));
    const direction = sortDir === 'asc' ? 1 : -1;
    return filtered.sort((firstLog, secondLog) => ((startTime.get(firstLog._id) ?? 0) - (startTime.get(secondLog._id) ?? 0)) * direction);
  }, [overrides.logs, relayFilter, commandFilter, stateFilter, sortDir]);
  // Đổi Zone hoặc dữ liệu tải lại ít đi thì trang đang xem không vượt quá trang cuối
  const lastPage = Math.max(1, Math.ceil(visibleLogs.length / PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const shownLogs = visibleLogs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  // Số điều kiện đổi khỏi mặc định, kể cả chiều sắp xếp
  const changedFilters = Number(relayFilter !== 'all') + Number(commandFilter !== 'all') + Number(stateFilter !== 'all') + Number(sortDir !== DEFAULT_SORT_DIR);
  // Đổi bộ lọc thì về trang 1
  const withReset = <V,>(setter: (value: V) => void) => (value: V) => { setter(value); setPage(1); };
  const clearFilters = () => {
    setRelayFilter('all');
    setCommandFilter('all');
    setStateFilter('all');
    setSortDir(DEFAULT_SORT_DIR);
    setPage(1);
  };

  // Nhãn vai trò chỉ khi backend trả đúng mã vai trò frontend biết, không hiện mã thô
  const roleLabel = (role: string | undefined): string => {
    if (role === 'DOMAIN_EXPERT') return t('override.roleExpert');
    if (!role || !(role in roleDict.vi)) return NO_VALUE;
    return translateRole(role as Role);
  };

  const columns: DataTableColumn<RelayOverrideLog>[] = [
    {
      key: 'relay',
      header: t('override.colRelay'),
      className: 'w-[30%]',
      render: log => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{t(`relay.${log.relay}`)}</p>
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate text-warmGray">
              {log.state ? t('override.forcedOn') : t('override.forcedOff')} · {nodeById.get(log.node_id)?.device_id ?? NO_VALUE}
            </p>
            <SimulatedBadge simulated={nodeById.get(log.node_id)?.simulated} />
          </div>
        </div>
      ),
    },
    {
      key: 'by',
      header: t('override.colBy'),
      className: 'w-[26%]',
      render: log => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{log.started_by?.full_name ?? t('override.unknownUser')}</p>
          <p className="truncate text-warmGray">{roleLabel(log.started_by_role)}</p>
        </div>
      ),
    },
    {
      key: 'start',
      header: t('override.colStart'),
      className: 'w-[22%]',
      render: log => (
        <div className="min-w-0">
          <p className="truncate tabular-nums">{dateTime(log.started_at)}</p>
          <p className="truncate text-warmGray">{t('override.deadline', { time: hourMinute(log.expires_at) })}</p>
        </div>
      ),
    },
    {
      key: 'end',
      header: t('override.colEnd'),
      className: 'w-[22%]',
      render: log => {
        if (!log.ended_at || !log.end_reason) {
          return <span className={cn(BADGE_CLASS, 'bg-statusYellow/70 text-charcoal')}>{t('override.active')}</span>;
        }
        return (
          <div className="min-w-0">
            <span className={cn(BADGE_CLASS, 'bg-warmGray/15 text-warmGray')}>{t(`override.end.${log.end_reason}`)}</span>
            <p className="mt-1 truncate tabular-nums text-warmGray">{hourMinute(log.ended_at)}</p>
          </div>
        );
      },
    },
  ];

  // Thân khung theo trạng thái tải, lỗi, chưa có thiết bị, chưa có lần nào
  let body = (
    <>
      {/* Hàng lọc như các trang khác: thiết bị, lệnh, trạng thái, xếp theo lúc bắt đầu, Huỷ lọc ở cuối hàng */}
      {overrides.logs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <SelectMenu
            ariaLabel={t('override.filterRelay')}
            value={relayFilter}
            onChange={withReset(setRelayFilter)}
            options={[{ value: 'all', label: t('override.allRelays') }, ...RELAYS.map(relay => ({ value: relay, label: t(`relay.${relay}`) }))]}
          />
          <SelectMenu
            ariaLabel={t('override.filterCommand')}
            value={commandFilter}
            onChange={withReset(setCommandFilter)}
            options={[
              { value: 'all', label: t('override.allCommands') },
              { value: 'on', label: t('override.forcedOn') },
              { value: 'off', label: t('override.forcedOff') },
            ]}
          />
          <SelectMenu
            ariaLabel={t('override.filterState')}
            value={stateFilter}
            onChange={withReset(setStateFilter)}
            options={[
              { value: 'all', label: t('override.allStates') },
              { value: 'active', label: t('override.active') },
              { value: 'ended', label: t('override.ended') },
            ]}
          />
          <SortChips
            fields={[{ key: 'started_at', label: t('override.colStart') }]}
            sortBy="started_at"
            sortDir={sortDir}
            onChange={() => { setSortDir(current => (current === 'desc' ? 'asc' : 'desc')); setPage(1); }}
            changed={sortDir !== DEFAULT_SORT_DIR}
          />
          {changedFilters > 0 && <ClearFiltersButton count={changedFilters} onClick={clearFilters} />}
        </div>
      )}
      <DataTable
        columns={columns}
        rows={shownLogs}
        getRowKey={log => log._id}
        emptyMessage={t(overrides.logs.length > 0 ? 'override.emptyFiltered' : 'override.empty')}
        minTableWidth={TABLE_MIN_WIDTH}
      />
      {visibleLogs.length > PAGE_SIZE && (
        <Pagination variant="full" page={currentPage} limit={PAGE_SIZE} total={visibleLogs.length} onChange={setPage} />
      )}
    </>
  );
  if (allNodes && nodes.length === 0) body = <EmptyState title={t('override.noDevice')} />;
  if (isLoadingNodes || overrides.isLoading) body = <LoadingSkeleton count={4} className="h-12 w-full" />;
  if (isNodesError || overrides.isError) {
    body = (
      <EmptyState
        title={t('common.loadError')}
        action={(
          <Button variant="secondary" size="sm" onClick={() => { void refetchNodes(); overrides.refetch(); }}>
            {t('common.retry')}
          </Button>
        )}
      />
    );
  }

  return (
    <FarmFrame title={t('override.title')} description={t('override.subtitle')} className={className}>
      {body}
    </FarmFrame>
  );
}
