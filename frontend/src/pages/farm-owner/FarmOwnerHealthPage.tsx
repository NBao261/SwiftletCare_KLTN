import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import type { HealthDayScope } from '@/apis/shared/healthDays.api';
import ScopeFilter from '@/components/common/ScopeFilter';
import TableEmptyState from '@/components/common/TableEmptyState';
import DisagreementsSection from '@/components/common/DisagreementsSection';
import HealthDayDrawer from '@/components/features/farm-owner/health/HealthDayDrawer';
import HealthHouseBoard from '@/components/features/farm-owner/health/HealthHouseBoard';
import HealthLevelsModal from '@/components/common/HealthLevelsModal';
import HealthRatingModal from '@/components/features/farm-owner/health/HealthRatingModal';
import HealthReportSection from '@/components/common/HealthReportSection';
import { HOVER_DARK_BUTTON, shiftDate, vietnamDate } from '@/components/common/healthDay.utils';
import HeaderActions from '@/components/layouts/HeaderActions';
import { Button, EmptyState, LoadingSkeleton, SectionCard, SelectMenu } from '@/components/ui';
import NoHouseAssignedState from '@/components/common/NoHouseAssignedState';
import { healthDict } from '@/constants/health.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useScopeFilter } from '@/hooks/shared/useScopeFilter';
import { useDownloadHealthCsv, useHealthDays } from '@/hooks/shared/useHealthDays';
import StatusTabs from '@/components/common/StatusTabs';
import { useToastStore } from '@/stores/toastStore';
import { healthDayApi } from '@/apis/shared/healthDays.api';
import { useZoneStore } from '@/stores/zoneStore';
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
  const { key: locationKey, state: locationState } = useLocation();
  // giữ history state (liên kết quay lại Thông báo) khi đổi tab
  const setTab = (value: HealthTab) => setSearchParams(previous => {
    const next = new URLSearchParams(previous);
    if (value === 'table') next.delete('tab');
    else next.set('tab', value);
    return next;
  }, { replace: true, state: locationState });

  // N ngày trước + hôm nay: ngày hôm nay − N còn đánh giá được tới hết hôm nay (hạn D+7), không được rơi khỏi bảng
  const to = vietnamDate();
  const from = shiftDate(to, -rangeDays);
  const farmIds = useMemo(() => (scope.farmId ? [scope.farmId] : scope.farms.map(farm => farm._id)), [scope.farmId, scope.farms]);
  const { days, isLoading, isError, error, refetch } = useHealthDays({ farmIds, houseId: scope.houseId, from, to });

  const house = scope.houses.find(item => item._id === scope.houseId);
  const downloadCsv = useDownloadHealthCsv();

  // CSV và báo cáo theo nhà hoặc farm đang lọc; xem tất cả trang trại mà chỉ có 1 farm thì dùng farm đó
  let csvScope: HealthDayScope | null = null;
  if (scope.houseId) csvScope = { houseId: scope.houseId };
  else if (scope.farmId) csvScope = { farmId: scope.farmId };
  else if (scope.farms.length === 1) csvScope = { farmId: scope.farms[0]._id };

  const openRating = useCallback((day: HouseHealthDay) => setRatingDay(day), []);
  const openView = useCallback((day: HouseHealthDay) => setViewDay(day), []);

  // Bấm thông báo ngày đánh giá: lấy ngày theo mã, đưa bộ lọc về nhà của ngày đó, rồi mở hộp chấm (đang chờ chấm) hoặc ngăn xem
  const linkedDayId = (locationState as { healthDayId?: string } | null)?.healthDayId;
  const setScopePath = useZoneStore(state => state.setScopePath);
  const handledDayKey = useRef<string>();
  useEffect(() => {
    if (!linkedDayId || scope.isLoading || handledDayKey.current === locationKey) return;
    handledDayKey.current = locationKey;
    healthDayApi.get(linkedDayId).then(response => {
      const linked = response.data.data;
      const farmName = scope.farms.find(farm => farm._id === linked.farm_id)?.name ?? '';
      setScopePath(linked.farm_id, farmName, linked.house_id, '');
      if (tab !== 'table') setTab('table');
      if (canRate && linked.my_rating_state === 'PENDING') setRatingDay(linked);
      else setViewDay(linked);
    }).catch(linkError => push(apiErrorMessage(linkError, t('page.errorTitle')), 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- một lần cho mỗi lượt điều hướng, khi khung lọc đã tải xong
  }, [linkedDayId, locationKey, scope.isLoading]);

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

  // Hàng tab dùng chung StatusTabs, trên thẻ: bảng ngày và bảng báo cáo, mỗi lúc 1 thẻ
  const tabs = (
    <StatusTabs
      ariaLabel={t('page.tabs')}
      value={tab}
      onChange={setTab}
      tabs={visibleTabs.map(value => ({ id: value, label: t(`${value}.title`) }))}
    />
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
              {/* Khoảng thời gian đứng đầu hàng nút: đổi khoảng thì cả trang đổi theo */}
              <SelectMenu
                ariaLabel={t('filter.range')}
                value={String(rangeDays)}
                highlightFiltered={false}
                onChange={value => setRangeDays(Number(value) as RangeDays)}
                options={RANGE_DAYS.map(value => ({ value: String(value), label: t(`filter.days${value}`) }))}
              />
              {!isTechnician && (
                <>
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
            <HealthHouseBoard days={days} from={from} to={to} canRate={canRate} onRate={openRating} onView={openView} />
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
      <HealthDayDrawer day={viewDay && (days.find(day => day._id === viewDay._id) ?? viewDay)} onClose={() => setViewDay(null)} onChanged={setViewDay} />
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
