import { CaretRightIcon } from '@phosphor-icons/react';

import SelectMenu from '@/components/ui/SelectMenu';
import { cn } from '@/lib/cn';
import { dashboardDict } from '@/constants/dashboard.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import type { ScopeFilterState } from '@/hooks/shared/useScopeFilter';

interface ScopeFilterProps {
  scope: ScopeFilterState;
  // Trang chỉ tính theo nhà (VD Chim ra vào): ô Zone luôn khoá xám ở "Tất cả Zone"
  lockZone?: boolean;
  // Trang chỉ tính theo trang trại (VD Tổng quan trại): ô Nhà và ô Zone luôn khoá
  lockHouse?: boolean;
  // Bậc sâu nhất trang dùng: các ô sâu hơn không hiện (trang chuyên gia); mặc định đủ 3 ô
  depth?: 'farm' | 'house' | 'zone';
}

// Ô khoá: nền xám, không bấm được
const LOCKED_CLASS = 'cursor-not-allowed border-warmGray/15 bg-warmGray/10 text-warmGray hover:border-warmGray/15';

// Dấu › giữa các ô: trang trại › nhà › Zone, ẩn trên điện thoại vì 3 ô xếp lưới
function Separator(): JSX.Element {
  return <CaretRightIcon size={12} weight="bold" aria-hidden className="shrink-0 text-warmGray/60 max-sm:hidden" />;
}

// Ô khoá: rê chuột vào hiện lý do vì sao không chọn được (khung chữ đen như nhãn thanh menu)
function LockedReason({ reason, children }: { reason?: string; children: JSX.Element }): JSX.Element {
  if (!reason) return children;
  return (
    <span className="group relative inline-flex max-sm:w-full">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute right-0 top-full z-40 mt-2 w-max max-w-64 rounded-lg bg-charcoal px-2.5 py-1.5 text-small font-semibold text-white opacity-0 shadow-dock transition-opacity duration-200 group-hover:opacity-100"
      >
        {reason}
      </span>
    </span>
  );
}

// Luôn đủ 3 ô (ô chưa chọn được thì khoá), chấm cam ở nơi có sự cố
export default function ScopeFilter({ scope, lockZone = false, lockHouse = false, depth = 'zone' }: ScopeFilterProps): JSX.Element {
  const { t } = useTranslation(dashboardDict);
  const isHouseLocked = lockHouse || !scope.farmId;
  const isZoneLocked = lockHouse || lockZone || !scope.houseId;
  // Lý do khoá: trang không chia nhỏ tới bậc đó, hoặc chưa chọn bậc trên
  let houseLockReason: string | undefined;
  if (lockHouse) houseLockReason = t('scope.lock.pageFarm');
  else if (!scope.farmId) houseLockReason = t('scope.lock.needFarm');
  let zoneLockReason: string | undefined;
  if (lockHouse) zoneLockReason = t('scope.lock.pageFarm');
  else if (lockZone) zoneLockReason = t('scope.lock.pageHouse');
  else if (!scope.houseId) zoneLockReason = t('scope.lock.needHouse');
  const hasHouseIssue = scope.houses.some(house => scope.issueHouseIds.has(house._id));
  const hasZoneIssue = scope.zones.some(zone => scope.issueZoneIds.has(zone._id));

  // Trang cần một trang trại / nhà / Zone: bỏ mục "Tất cả" của bậc đó, useScopeFilter đã tự chọn sẵn
  const needsFarm = scope.level !== 'none';
  const needsHouse = scope.level === 'house' || scope.level === 'zone';
  const needsZone = scope.level === 'zone';
  const farmOptions = [
    ...(needsFarm ? [] : [{ value: '', label: t('scope.allFarms') }]),
    ...scope.farms.map(farm => ({ value: farm._id, label: farm.name, warning: scope.issueFarmIds.has(farm._id) })),
  ];
  const houseOptions = [
    ...(needsHouse && !isHouseLocked ? [] : [{ value: '', label: t('page.allHouses'), warning: isHouseLocked && hasHouseIssue }]),
    ...(isHouseLocked ? [] : scope.houses).map(house => ({ value: house._id, label: house.name, warning: scope.issueHouseIds.has(house._id) })),
  ];
  const zoneOptions = [
    ...(needsZone && !isZoneLocked ? [] : [{ value: '', label: t('scope.allZones'), warning: isZoneLocked && hasZoneIssue }]),
    ...(isZoneLocked ? [] : scope.zones).map(zone => ({ value: zone._id, label: zone.name, warning: scope.issueZoneIds.has(zone._id) })),
  ];

  return (
    <div
      role="group"
      aria-label={t('scope.filterLabel')}
      className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-warmGray/15 bg-white/80 p-1 shadow-icon max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:rounded-3xl"
    >
      <SelectMenu
        ariaLabel={t('scope.farmLabel')}
        value={scope.farmId}
        options={farmOptions}
        onChange={scope.setFarmId}
        warningLabel={t('scope.warning')}
        highlightFiltered={false}
        className="h-9 w-48 justify-between max-sm:col-span-2 max-sm:w-full"
      />
      {depth !== 'farm' && <Separator />}
      {depth !== 'farm' && <LockedReason reason={houseLockReason}><SelectMenu
        ariaLabel={t('page.houseLabel')}
        value={isHouseLocked ? '' : scope.houseId}
        options={houseOptions}
        onChange={scope.setHouseId}
        warningLabel={t('scope.warning')}
        disabled={isHouseLocked}
        highlightFiltered={false}
        className={cn('h-9 w-44 justify-between max-sm:w-full', isHouseLocked && LOCKED_CLASS)}
      /></LockedReason>}
      {depth === 'zone' && <Separator />}
      {depth === 'zone' && <LockedReason reason={zoneLockReason}><SelectMenu
        ariaLabel={t('scope.zoneLabel')}
        value={isZoneLocked ? '' : scope.zone?._id ?? ''}
        options={zoneOptions}
        onChange={scope.setZoneId}
        warningLabel={t('scope.warning')}
        disabled={isZoneLocked}
        highlightFiltered={false}
        className={cn('h-9 w-36 justify-between max-sm:w-full', isZoneLocked && LOCKED_CLASS)}
      /></LockedReason>}
    </div>
  );
}
