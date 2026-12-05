import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import type { HealthDayScope } from '@/apis/shared/healthDays.api';
import ScopeFilter from '@/components/common/ScopeFilter';
import TableEmptyState from '@/components/common/TableEmptyState';
import DisagreementsSection from '@/components/common/DisagreementsSection';
import HealthDayDrawer from '@/components/features/farm-owner/health/HealthDayDrawer';
import HealthDayOverview from '@/components/features/farm-owner/health/HealthDayOverview';
import HealthDayTable from '@/components/features/farm-owner/health/HealthDayTable';
import HealthLevelsModal from '@/components/common/HealthLevelsModal';
import HealthRatingModal from '@/components/features/farm-owner/health/HealthRatingModal';
import HealthReportSection from '@/components/common/HealthReportSection';
import { HOVER_DARK_BUTTON, shiftDate, vietnamDate } from '@/components/common/healthDay.utils';
import HeaderActions from '@/components/layouts/HeaderActions';
import { Button, EmptyState, FilterChip, LoadingSkeleton, SectionCard } from '@/components/ui';
import NoHouseAssignedState from '@/components/common/NoHouseAssignedState';
import { healthDict } from '@/constants/health.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useScopeFilter } from '@/hooks/shared/useScopeFilter';
import { useDownloadHealthCsv, useHealthDays } from '@/hooks/shared/useHealthDays';
import { cn } from '@/lib/cn';
import { useToastStore } from '@/stores/toastStore';
import type { HouseHealthDay } from '@/types';
import LoadError from '@/components/ui/LoadError'

// Khoảng ngày xem được (thêm hôm nay, tối đa 31 ngày một lần đọc)
const RANGE_DAYS = [7, 14, 30] as const;
type RangeDays = (typeof RANGE_DAYS)[number];
// Tên tab trùng tiền tố khoá tiêu đề thẻ (table.title, report.title, disagreements.title)
const TABS = ['table', 'report', 'disagreements'] as const;
type HealthTab = (typeof TABS)[number];

// Tải blob CSV backend trả về (đã có BOM, ngôn ngữ theo lang)
function saveCsv(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

// trạng thái sức khỏe theo ngày của nhà yến và đánh giá ngày sau khi xem trạng thái; Farm Owner và Domain Expert
export default function FarmOwnerHealthPage(): JSX.Element {
  const { t, lang } = useTranslation(healthDict);
  // Trạng thái tính theo nhà yến nên chỉ lọc tới nhà (ô Zone khoá)
  const scope = { ...useScopeFilter(), zone: undefined };
  const isExpert = usePermission('DOMAIN_EXPERT');
  const isTechnician = usePermission('FARM_TECHNICIAN');
  // Farm Owner và Kỹ thuật viên đánh giá ngày; Domain Expert xem đủ trạng thái (my_rating_state null), backend trả 403 khi chấm
  const canRate = !isExpert;
  const push = useToastStore(state => state.push);
  const apiErrorMessage = useApiErrorMessage();

  const [rangeDays, setRangeDays] = useState<RangeDays>(7);
  const [isToRateOnly, setIsToRateOnly] = useState(false);
  const [ratingDay, setRatingDay] = useState<HouseHealthDay | null>(null);
  const [viewDay, setViewDay] = useState<HouseHealthDay | null>(null);
  const [isLevelsOpen, setIsLevelsOpen] = useState(false);
  // Tab nằm trên URL (?tab=report) để từ trang chi tiết báo cáo quay lại đúng tab
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedFarm = scope.farms.find(farm => farm._id === scope.farmId);
  // chỉ Farm Owner xem ngày lệch và chỉnh mức ở đây, chuyên gia xem ở trang của mình
  const canReviewDisagreements = usePermission('FARM_OWNER');
  // Chuyên gia xem và kết luận báo cáo ở /domain-expert/reports (FE_Design c), ở đây chỉ còn bảng ngày
  const visibleTabs = TABS.filter(value => (value !== 'report' || !isExpert) && (value !== 'disagreements' || canReviewDisagreements));
  const tabParam = searchParams.get('tab');
  const tab: HealthTab = visibleTabs.find(value => value === tabParam) ?? 'table';
  const setTab = (value: HealthTab) => setSearchParams(previous => {
    const next = new URLSearchParams(previous);
    if (value === 'table') next.delete('tab');
    else next.set('tab', value);
    return next;
  }, { replace: true });

  // N ngày trước + hôm nay: ngày hôm nay − N còn đánh giá được tới hết hôm nay (hạn D+7), không được rơi khỏi bảng
  const to = vietnamDate();
  const from = shiftDate(to, -rangeDays);
  const farmIds = useMemo(() => (scope.farmId ? [scope.farmId] : scope.farms.map(farm => farm._id)), [scope.farmId, scope.farms]);
  const { days, isLoading, isError, error, refetch } = useHealthDays({ farmIds, houseId: scope.houseId, from, to });
  const pendingDays = useMemo(() => days.filter(day => day.my_rating_state === 'PENDING'), [days]);
  const shownDays = canRate && isToRateOnly ? pendingDays : days;

  const house = scope.houses.find(item => item._id === scope.houseId);
  const downloadCsv = useDownloadHealthCsv();

  // CSV và báo cáo theo nhà hoặc farm đang lọc; xem tất cả trang trại mà chỉ có 1 farm thì dùng farm đó
  let csvScope: HealthDayScope | null = null;
  if (scope.houseId) csvScope = { houseId: scope.houseId };
  else if (scope.farmId) csvScope = { farmId: scope.farmId };
  else if (scope.farms.length === 1) csvScope = { farmId: scope.farms[0]._id };

  const openRating = useCallback((day: HouseHealthDay) => setRatingDay(day), []);
  const openView = useCallback((day: HouseHealthDay) => setViewDay(day), []);

  function handleExport(): void {
    if (!csvScope) return;
    downloadCsv.mutate({ ...csvScope, from, to, lang }, {
      onSuccess: blob => saveCsv(blob, `suc-khoe-nha-yen-${from}-${to}.csv`),
      onError: exportError => push(apiErrorMessage(exportError, t('page.exportFailed')), 'error'),
    });
  }

  const filter = (
    <>
      <HeaderActions>
        <ScopeFilter scope={scope} lockZone />
      </HeaderActions>
    </>
  );

  // Tab pill như AdminUsersPage, trên thẻ: bảng ngày và bảng báo cáo, mỗi lúc 1 thẻ
  const tabs = (
    <div className="inline-flex gap-1 self-start rounded-full bg-warmGray/10 p-1" role="tablist" aria-label={t('page.tabs')}>
      {visibleTabs.map(value => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={tab === value}
          onClick={() => setTab(value)}
          className={cn(
            'h-9 whitespace-nowrap rounded-full px-4 text-small font-semibold transition-colors duration-150',
            tab === value ? 'bg-white text-charcoal shadow-card' : 'text-warmGray hover:text-charcoal',
          )}
        >
          {t(`${value}.title`)}
        </button>
      ))}
    </div>
  );

  if (scope.farms.length === 0 && !scope.isLoading) {
    if (isTechnician) return <NoHouseAssignedState />;
    return (
      <EmptyState
        title={t('page.noFarmTitle')}
        description={t('page.noFarmDesc')}
        action={isExpert || isTechnician ? undefined : (
          <Link to="/farms">
            <Button>{t('page.goFarms')}</Button>
          </Link>
        )}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {filter}
      {visibleTabs.length > 1 && tabs}

      {/* Thẻ trắng kéo hết chiều cao còn lại của màn hình */}
      {tab === 'table' ? (
        <SectionCard
          className="flex-1"
          title={t('table.title')}
          description={t(canRate ? 'table.subtitle' : 'table.subtitleExpert')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {/* Mức chỉ số do chủ nhà yến và Chuyên gia đặt; Kỹ thuật viên không đọc (backend 403) */}
              {!isTechnician && (
                <>
                  {!house && <span className="text-small text-warmGray">{t('page.levelsNeedHouse')}</span>}
                  <Button
                    variant="secondary"
                    size="sm"
                    className={HOVER_DARK_BUTTON}
                    disabled={!house}
                    title={house ? undefined : t('page.levelsNeedHouse')}
                    onClick={() => setIsLevelsOpen(true)}
                  >
                    {t('page.levels')}
                  </Button>
                </>
              )}
              <Button variant="secondary" size="sm" className={HOVER_DARK_BUTTON} disabled={!csvScope} loading={downloadCsv.isPending} onClick={handleExport}>
                {t('page.export')}
              </Button>
            </div>
          }
        >
          <div className="flex flex-wrap justify-end gap-2">
            {RANGE_DAYS.map(value => (
              <FilterChip key={value} active={rangeDays === value} label={t(`filter.days${value}`)} onClick={() => setRangeDays(value)} />
            ))}
          </div>

          {/* Đang tải: LoadingSkeleton (FE_Design 13.5); rỗng: khung viền đứt chứa hình minh hoạ bảng */}
          {isLoading || scope.isLoading ? (
            <LoadingSkeleton count={5} className="h-14 w-full" />
          ) : isError ? (
            <LoadError title={t('page.errorTitle')} error={error} onRetry={() => void refetch()} />
          ) : days.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-warmGray/30 px-6 py-12">
              <TableEmptyState title={t('table.emptyTitle')} description={t('table.emptyHint')} />
            </div>
          ) : (
            <>
              <HealthDayOverview days={days} from={from} to={to} canRate={canRate} onRate={openRating} onView={openView} />

              {/* Bảng đầy đủ các ngày: gập lại để trang không lặp dải ô ngày */}
              <details className="group rounded-2xl border border-warmGray/15">
                <summary className="flex cursor-pointer select-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-sm font-semibold text-charcoal transition-colors duration-150 hover:bg-warmGray/10 group-open:rounded-b-none">
                  {t('overview.tableToggle', { n: days.length })}
                </summary>
                <div className="flex flex-col gap-4 px-5 pb-5">
                  {canRate && (
                    <div className="flex flex-wrap gap-2">
                      <FilterChip active={!isToRateOnly} label={t('filter.all')} onClick={() => setIsToRateOnly(false)} />
                      <FilterChip active={isToRateOnly} label={t('filter.toRate', { n: pendingDays.length })} onClick={() => setIsToRateOnly(true)} />
                    </div>
                  )}
                  {shownDays.length === 0 ? (
                    <div className="flex items-center justify-center rounded-2xl border border-dashed border-warmGray/30 px-6 py-10">
                      <TableEmptyState title={t('table.emptyToRateTitle')} description={t('table.emptyToRateHint')} />
                    </div>
                  ) : (
                    <HealthDayTable days={shownDays} canRate={canRate} onRate={openRating} onView={openView} />
                  )}
                </div>
              </details>
            </>
          )}
        </SectionCard>
      ) : tab === 'report' ? (
        <HealthReportSection scope={csvScope} house={house ? { id: house._id, name: house.name } : null} />
      ) : (
        <DisagreementsSection
          farmId={csvScope?.farmId ?? scope.farmId}
          farmName={selectedFarm?.name ?? (scope.farms.length === 1 ? scope.farms[0].name : '')}
          houseId={scope.houseId}
        />
      )}

      <HealthRatingModal day={ratingDay} onClose={() => setRatingDay(null)} onDone={setViewDay} />
      <HealthDayDrawer day={viewDay} onClose={() => setViewDay(null)} onChanged={setViewDay} />
      {house && !isTechnician && (
        <HealthLevelsModal
          open={isLevelsOpen}
          onClose={() => setIsLevelsOpen(false)}
          house={{ id: house._id, name: house.name }}
          readOnlyNote={t('levels.readOnlyExpert')}
        />
      )}
    </div>
  );
}
