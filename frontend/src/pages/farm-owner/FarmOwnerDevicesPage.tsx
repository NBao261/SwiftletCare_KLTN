import { useEffect, useMemo, useRef, useState } from 'react';
import { PlusIcon } from '@phosphor-icons/react';
import { useLocation, useNavigate } from 'react-router-dom';

import ScopeFilter from '@/components/common/ScopeFilter';
import ChoiceChips from '@/components/ui/ChoiceChips';
import FilteredEmptyState from '@/components/common/FilteredEmptyState';
import HeaderActions from '@/components/layouts/HeaderActions';
import DeviceDetailDrawer from '@/components/features/farm-owner/devices/DeviceDetailDrawer';
import DeviceListTable from '@/components/features/farm-owner/devices/DeviceListTable';
import { listDeviceRows } from '@/components/features/farm-owner/devices/deviceInventory';
import { compareAttention, needsAttention, NO_OPEN_ITEMS } from '@/components/features/farm-owner/devices/deviceWork';
import RemovedDevicesSection from '@/components/features/farm-owner/devices/RemovedDevicesSection';
import { Button, EmptyState, ErrorNotice, LoadingSkeleton, SectionCard } from '@/components/ui';
import { devicesDict } from '@/constants/devices.i18n';
import { DEVICE_SETUP_ROLES } from '@/constants/roles';
import { usePermission } from '@/hooks/common/usePermission';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useDeviceInventory } from '@/hooks/farm-owner/useDeviceInventory';
import { useDeviceOpenItems } from '@/hooks/farm-owner/useDeviceOpenItems';
import { useScopeFilter } from '@/hooks/shared/useScopeFilter';
import { useZoneStore } from '@/stores/zoneStore';
import type { DeviceStatus } from '@/types';

// Tab "Cần xử lý" đứng ngay sau "Tất cả": thiết bị mất kết nối, camera lỗi hoặc còn cảnh báo thiết bị mở
const STATUS_TABS = ['all', 'attention', 'ONLINE', 'PENDING'] as const satisfies readonly (DeviceStatus | 'all' | 'attention')[];
type StatusTab = (typeof STATUS_TABS)[number];

// Thiết bị của Farm Owner và Farm Technician; Domain Expert chỉ xem
export default function FarmOwnerDevicesPage(): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const navigate = useNavigate();
  // Farm Owner thiết lập thiết bị; chuyên gia chỉ xem trang này
  const canSetUp = usePermission(...DEVICE_SETUP_ROLES);
  const scope = useScopeFilter();
  const { houses, houseId, zones, zone, isLoading: isLoadingScope } = scope;
  // Tab mặc định chọn một lần, sau khi việc đang mở tải xong, để danh sách không tự nhảy tab giữa chừng
  const [chosenTab, setChosenTab] = useState<StatusTab>();
  const apiErrorMessage = useApiErrorMessage();
  const isTechnician = usePermission('FARM_TECHNICIAN');
  // Phạm vi: 1 nhà đang lọc hoặc mọi nhà của farm; chọn 1 Zone thì còn bộ điều khiển của Zone đó và camera của nhà
  const scopedHouses = useMemo(() => (houseId ? houses.filter(house => house._id === houseId) : houses), [houses, houseId]);
  const { inventory, isLoading, isError, refetch } = useDeviceInventory(scopedHouses, zones, zone?._id);

  // Cảnh báo thiết bị còn mở của các nhà trong phạm vi, để biết thiết bị nào cần xử lý
  const openItems = useDeviceOpenItems(useMemo(() => scopedHouses.map(house => house._id), [scopedHouses]), false);
  const { itemsByDevice } = openItems;

  const allRows = useMemo(() => listDeviceRows(inventory), [inventory]);
  // Dòng cần xử lý, mất kết nối lâu nhất lên đầu
  const attentionRows = useMemo(
    () => allRows
      .map(row => ({ row, device: row.device, items: itemsByDevice.get(row.device.id) ?? NO_OPEN_ITEMS }))
      .filter(entry => needsAttention(entry.device, entry.items))
      .sort(compareAttention)
      .map(entry => entry.row),
    [allRows, itemsByDevice],
  );
  // Số thiết bị theo từng tab, đếm 1 lần
  const counts = useMemo(() => {
    const result: Record<StatusTab, number> = { all: allRows.length, attention: attentionRows.length, ONLINE: 0, PENDING: 0 };
    for (const row of allRows) {
      if (row.device.status === 'ONLINE' || row.device.status === 'PENDING') result[row.device.status] += 1;
    }
    return result;
  }, [allRows, attentionRows]);
  const statusTab = chosenTab ?? 'all';
  const isSettled = !isLoadingScope && !isLoading && !openItems.isLoading;
  // Kỹ thuật viên vào "Cần xử lý" khi có việc, còn lại vào "Tất cả"; chốt lại để lượt tải sau không đổi tab
  useEffect(() => {
    if (chosenTab === undefined && isSettled) setChosenTab(isTechnician && counts.attention > 0 ? 'attention' : 'all');
  }, [chosenTab, isSettled, isTechnician, counts.attention]);
  const visibleRows = useMemo(() => {
    if (statusTab === 'all') return allRows;
    if (statusTab === 'attention') return attentionRows;
    return allRows.filter(row => row.device.status === statusTab);
  }, [allRows, attentionRows, statusTab]);

  // Bấm một dòng mở khung chi tiết bên phải; giữ id rồi tra lại dòng để khung theo số mới nhất, thiết bị gỡ đi thì khung tự đóng
  const [openDeviceId, setOpenDeviceId] = useState<string>();
  const openRow = useMemo(() => allRows.find(row => row.device.id === openDeviceId), [allRows, openDeviceId]);

  // Bấm thông báo thao tác thiết bị: mở ngăn của thiết bị đó; thiết bị ngoài nhà đang lọc thì nới ra mọi trang trại một lần
  const location = useLocation();
  const linkedDeviceId = (location.state as { deviceId?: string } | null)?.deviceId;
  const setScopeFarm = useZoneStore(state => state.setScopeFarm);
  // Mỗi lượt điều hướng xử lý một lần: đóng ngăn rồi danh sách làm mới không mở lại
  const handledKey = useRef<string>();
  const widenedKey = useRef<string>();
  useEffect(() => {
    if (!linkedDeviceId || isLoadingScope || isLoading || handledKey.current === location.key) return;
    if (allRows.some(row => row.device.id === linkedDeviceId)) {
      handledKey.current = location.key;
      setChosenTab('all');
      setOpenDeviceId(linkedDeviceId);
    } else if (widenedKey.current !== location.key) {
      widenedKey.current = location.key;
      setScopeFarm('', '');
    } else {
      handledKey.current = location.key;
    }
  }, [linkedDeviceId, location.key, allRows, isLoadingScope, isLoading, setScopeFarm]);

  let body = (
    <>
      {openItems.isError && (
        <ErrorNotice onRetry={openItems.refetch}>{apiErrorMessage(openItems.error, t('open.loadFailed'))}</ErrorNotice>
      )}
      {/* Danh sách trống: khung viền đứt như trang Cảnh báo; đang ở tab khác "Tất cả" thì có nút xem tất cả */}
      {visibleRows.length === 0 ? (
        <FilteredEmptyState
          title={t(allRows.length > 0 ? 'list.emptyTab' : 'list.noDevice')}
          onShowAll={statusTab !== 'all' && allRows.length > 0 ? () => setChosenTab('all') : undefined}
        />
      ) : (
        <DeviceListTable rows={visibleRows} hasAnyDevice={allRows.length > 0} onOpen={row => setOpenDeviceId(row.device.id)} />
      )}
    </>
  );
  // Kỹ thuật viên chưa có tab mặc định thì chờ, kẻo thấy "Tất cả" rồi bị chuyển sang "Cần xử lý"
  if (isLoadingScope || isLoading || (isTechnician && chosenTab === undefined && openItems.isLoading)) body = <LoadingSkeleton count={4} className="h-16 w-full" />;
  if (isError) {
    body = (
      <EmptyState
        title={t('list.errorTitle')}
        description={t('list.errorDesc')}
        action={<Button variant="secondary" size="sm" onClick={refetch}>{t('list.retry')}</Button>}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* Khung lọc trên header, dưới xl xuống hàng riêng */}
      <HeaderActions>
        <ScopeFilter scope={scope} />
      </HeaderActions>

      {/* Khung trắng giãn tới cuối trang dù danh sách ngắn, như trang Cảnh báo */}
      <SectionCard
        className="flex-1"
        description={t('list.short')}
        help={t('list.help')}
        action={canSetUp && (
          <Button size="sm" onClick={() => navigate('/devices/onboarding')}>
            <PlusIcon size={14} weight="bold" />
            {t('list.setup')}
          </Button>
        )}
      >
        {/* Trạng thái dàn thành hàng chip trong khung, chip đang chọn nền đen (như Work Order); số cần xử lý ghi sau tên */}
        <ChoiceChips
          ariaLabel={t('list.filterStatus')}
          value={statusTab}
          onChange={setChosenTab}
          options={STATUS_TABS.map(id => ({ value: id, label: id === 'attention' && counts.attention > 0 ? `${t(`tab.${id}`)} (${counts.attention})` : t(`tab.${id}`) }))}
        />
        {body}
      </SectionCard>
      {/* thiết bị gỡ nhầm khôi phục được trong 24 giờ */}
      <RemovedDevicesSection />
      {/* key theo thiết bị: thiết bị biến mất hay đổi sang thiết bị khác thì khung dựng lại, popup con đang mở không sót sang */}
      <DeviceDetailDrawer key={openRow?.device.id ?? 'closed'} row={openRow} onClose={() => setOpenDeviceId(undefined)} />
    </div>
  );
}
