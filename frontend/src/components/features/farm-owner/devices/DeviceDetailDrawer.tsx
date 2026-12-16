import { useMemo, useState } from 'react';
import { ArrowClockwiseIcon, CalendarBlankIcon, CpuIcon, GearSixIcon, MusicNotesIcon, SlidersHorizontalIcon, VideoCameraIcon } from '@phosphor-icons/react';

import SimulatedBadge from '@/components/common/SimulatedBadge';
import StatusDot from '@/components/common/StatusDot';
import { ActionsMenu, ErrorNotice } from '@/components/ui';
import { Drawer } from '@/components/ui/Drawer';
import ConfirmModal from '@/components/ui/ConfirmModal';
import CameraSourceModal from '@/components/features/farm-owner/devices/CameraSourceModal';
import DeviceDetailInfo from '@/components/features/farm-owner/devices/DeviceDetailInfo';
import KitComponentsToggle from '@/components/features/farm-owner/devices/KitComponentsToggle';
import LullabyTracksModal from '@/components/features/farm-owner/devices/LullabyTracksModal';
import MoveControllerModal from '@/components/features/farm-owner/devices/MoveControllerModal';
import RemoveDeviceModal from '@/components/features/farm-owner/devices/RemoveDeviceModal';
import ReplaceControllerModal from '@/components/features/farm-owner/devices/ReplaceControllerModal';
import SpeakerScheduleModal from '@/components/features/farm-owner/devices/SpeakerScheduleModal';
import WifiResetGuideModal from '@/components/features/farm-owner/devices/WifiResetGuideModal';
import { canManageController, canRemoveDevice, canRestartController, canSetCameraSource } from '@/components/features/farm-owner/devices/deviceActions';
import type { DeviceRow } from '@/components/features/farm-owner/devices/deviceInventory';
import { NO_OPEN_ITEMS } from '@/components/features/farm-owner/devices/deviceWork';
import { WIFI_CHANGE_POLL_MS, isWaitingForWifiChange } from '@/components/features/farm-owner/devices/wifiChange';
import { OTA_PROGRESS_POLL_MS, hasPendingOta } from '@/constants/ota';
import { DETAIL_BUTTON_CLASS } from '@/components/features/farm-owner/harvest/harvest.constants';
import { devicesDict } from '@/constants/devices.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useDeviceOpenItems } from '@/hooks/farm-owner/useDeviceOpenItems';
import { useSendNodeCommand, useSensorNodes } from '@/hooks/shared/useDevices';
import { useOpenZoneTuning } from '@/hooks/shared/useOpenZoneTuning';
import { cn } from '@/lib/cn';
import { RELEARN_CURRENT_SINCE, RESTART_SUPPORT_SINCE, restartBlockCode } from '@/lib/deviceCommand';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

// Popup đang mở từ khung chi tiết
type DevicePopup = 'schedule' | 'tracks' | 'restart' | 'relearn' | 'move' | 'replace' | 'remove' | 'wifi' | 'cameraSource';

interface DeviceDetailDrawerProps {
  // Dòng thiết bị đang xem; không có thì khung đóng
  row?: DeviceRow;
  onClose: () => void;
}

// Khung chi tiết 1 thiết bị trượt từ phải: thông tin ở giữa, nút theo quyền luôn nằm dưới đáy
export default function DeviceDetailDrawer({ row, onClose }: DeviceDetailDrawerProps): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const apiErrorMessage = useApiErrorMessage();
  const role = useAuthStore(state => state.user?.role);
  const push = useToastStore(state => state.push);
  const sendCommand = useSendNodeCommand();
  const openZoneTuning = useOpenZoneTuning();
  // Lịch loa ru chỉ Farm Owner đặt, Tech và Expert xem (BR-07); danh sách bài thì Farm Technician cũng xem được (chỉ đọc)
  const canOperateSpeaker = usePermission('FARM_OWNER');
  const canSeeSchedule = usePermission('FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT');
  const canSeeTracks = usePermission('FARM_OWNER', 'FARM_TECHNICIAN');
  const [popup, setPopup] = useState<DevicePopup>();

  const device = row?.device;
  const isSensor = device?.type === 'sensor';
  // Việc còn mở của nhà, kể cả phiếu công việc; cùng cache với danh sách
  const openItems = useDeviceOpenItems(row ? [row.house._id] : [], true);
  // Bản ghi node đầy đủ (lịch, âm lượng, bài đang chọn); đang chờ kết quả đổi Wi-Fi từ xa hay đang cập nhật firmware thì hỏi lại
  const { data: sensorNodes } = useSensorNodes(undefined, {
    refetchInterval: query => {
      if (isWaitingForWifiChange(query.state.data, Date.now())) return WIFI_CHANGE_POLL_MS;
      return hasPendingOta(query.state.data) ? OTA_PROGRESS_POLL_MS : false;
    },
  });
  const node = useMemo(() => (device ? sensorNodes?.find(item => item._id === device.id) : undefined), [sensorNodes, device]);

  // Vì sao chưa gửi được lệnh khởi động lại: mất kết nối, đang chờ kết nối, firmware cũ
  const restartCode = device ? restartBlockCode({ status: device.status, firmware_version: device.version }) : undefined;
  const restartBlockedReason = restartCode ? t(`block.${restartCode}`, { version: device?.version ?? '', min: RESTART_SUPPORT_SINCE }) : undefined;
  const canRestart = device ? canRestartController(role, device) : false;
  // Học lại dòng bơm và quạt sau khi thay tải: cùng người được khởi động lại, firmware từ RELEARN_CURRENT_SINCE
  const relearnCode = device ? restartBlockCode({ status: device.status, firmware_version: device.version }, RELEARN_CURRENT_SINCE) : undefined;
  const relearnBlockedReason = relearnCode
    ? t(`relearn.block.${relearnCode === 'pending' ? 'offline' : relearnCode}`, { version: device?.version ?? '', min: RELEARN_CURRENT_SINCE })
    : undefined;

  function handleRestart(): void {
    if (!device) return;
    sendCommand.mutate({ nodeId: device.id, input: { command: 'RESTART' } }, {
      onSuccess: () => push(t('restart.sent', { id: device.deviceId })),
      // Firmware dưới COMMAND_SUPPORT_SINCE (1.4.0) trả 501
      onError: reason => push((reason as { response?: { status?: number } }).response?.status === 501
        ? t('restart.unsupported')
        : apiErrorMessage(reason, t('restart.failed')), 'error'),
      onSettled: () => setPopup(undefined),
    });
  }

  function handleRelearn(): void {
    if (!device) return;
    sendCommand.mutate({ nodeId: device.id, input: { command: 'RELEARN_CURRENT' } }, {
      onSuccess: () => push(t('relearn.sent', { id: device.deviceId })),
      onError: reason => push(apiErrorMessage(reason, t('relearn.failed')), 'error'),
      onSettled: () => setPopup(undefined),
    });
  }

  const closePopup = () => setPopup(undefined);
  // Camera gắn cả nhà nên không dời hay thay theo Zone, chỉ gỡ
  const moreActions = device ? [
    ...(canManageController(role, device) ? [
      { label: t('action.move'), onClick: () => setPopup('move') },
      { label: t('action.replace'), onClick: () => setPopup('replace') },
      { label: t('action.wifiReset'), onClick: () => setPopup('wifi') },
    ] : []),
    ...(canRestart ? [{
      label: t('action.relearn'), onClick: () => setPopup('relearn'), disabled: Boolean(relearnBlockedReason), hint: relearnBlockedReason,
    }] : []),
    ...(canRemoveDevice(role) ? [{ label: t('action.remove'), onClick: () => setPopup('remove'), danger: true }] : []),
  ] : [];

  const header = device && row && (
    <div className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gray-100 text-charcoal">
        {isSensor ? <CpuIcon size={22} /> : <VideoCameraIcon size={22} />}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-h2 text-charcoal">{device.deviceId}</h2>
          <StatusDot status={device.status} />
          <SimulatedBadge simulated={device.simulated} />
        </div>
        <p className="mt-1 text-small text-warmGray">
          {[t(isSensor ? 'device.sensor' : 'device.camera'), row.house.name, row.zone?.name ?? t('detail.wholeHouse')].join(' · ')}
        </p>
      </div>
    </div>
  );

  // Nút đang có trong thẻ thiết bị cũ, theo quyền; khởi động lại không gửi được thì khoá, lý do ở chú thích
  const footer = device && (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {isSensor && row?.zone && (
        <button
          type="button"
          className={cn(DETAIL_BUTTON_CLASS, 'inline-flex items-center gap-1.5', !openZoneTuning && 'cursor-not-allowed opacity-50')}
          disabled={!openZoneTuning}
          onClick={() => row.zone && openZoneTuning?.(row.zone._id)}
        >
          <SlidersHorizontalIcon size={14} />
          {t('action.thresholds')}
        </button>
      )}
      {isSensor && canSeeSchedule && (
        <button type="button" className={cn(DETAIL_BUTTON_CLASS, 'inline-flex items-center gap-1.5')} onClick={() => setPopup('schedule')}>
          <CalendarBlankIcon size={14} />
          {t('action.schedule')}
        </button>
      )}
      {isSensor && canSeeTracks && (
        <button type="button" className={cn(DETAIL_BUTTON_CLASS, 'inline-flex items-center gap-1.5')} onClick={() => setPopup('tracks')}>
          <MusicNotesIcon size={14} />
          {t('action.tracks')}
        </button>
      )}
      {canRestart && (
        <button
          type="button"
          className={cn(DETAIL_BUTTON_CLASS, 'inline-flex items-center gap-1.5', restartBlockedReason && 'cursor-not-allowed opacity-50')}
          disabled={Boolean(restartBlockedReason)}
          title={restartBlockedReason}
          onClick={() => setPopup('restart')}
        >
          <ArrowClockwiseIcon size={14} />
          {t('action.restart')}
        </button>
      )}
      {canSetCameraSource(role, device) && (
        <button type="button" className={cn(DETAIL_BUTTON_CLASS, 'inline-flex items-center gap-1.5')} onClick={() => setPopup('cameraSource')}>
          <GearSixIcon size={14} />
          {t('action.cameraSource')}
        </button>
      )}
      {moreActions.length > 0 && <ActionsMenu items={moreActions} />}
    </div>
  );

  return (
    <>
      <Drawer open={Boolean(device)} onClose={onClose} title={device?.deviceId} size="lg" header={header} footer={footer}>
        {/* [&>*]:shrink-0: trong cột flex, thẻ overflow-hidden co lại và cắt nội dung thay vì để cột cuộn */}
        {device && (
          <div className="-mx-6 -my-5 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 [&>*]:shrink-0">
            {openItems.isError && (
              <ErrorNotice onRetry={openItems.refetch}>{apiErrorMessage(openItems.error, t('open.loadFailed'))}</ErrorNotice>
            )}
            <DeviceDetailInfo device={device} zoneName={row?.zone?.name} farmId={row?.house.farm_id} items={openItems.itemsByDevice.get(device.id) ?? NO_OPEN_ITEMS} />
            {isSensor && row?.zone && (
              <KitComponentsToggle zoneId={row.zone._id} nodes={[device]} thresholds={row.zone.thresholds} defaultOpen />
            )}
          </div>
        )}
      </Drawer>

      {popup === 'schedule' && node && <SpeakerScheduleModal node={node} onClose={closePopup} readOnly={!canOperateSpeaker} />}
      {popup === 'tracks' && node && <LullabyTracksModal node={node} onClose={closePopup} />}
      {popup === 'move' && device && <MoveControllerModal device={device} onClose={closePopup} />}
      {popup === 'replace' && device && <ReplaceControllerModal device={device} onClose={closePopup} />}
      {popup === 'remove' && device && <RemoveDeviceModal device={device} onClose={closePopup} />}
      {popup === 'wifi' && device && <WifiResetGuideModal device={device} node={node} onClose={closePopup} />}
      <CameraSourceModal camera={popup === 'cameraSource' ? device : undefined} onClose={closePopup} />
      <ConfirmModal
        open={popup === 'restart'}
        title={t('restart.title', { id: device?.deviceId ?? '' })}
        description={t('restart.desc')}
        confirmLabel={t('action.restart')}
        loading={sendCommand.isPending}
        onConfirm={handleRestart}
        onCancel={closePopup}
      />
      <ConfirmModal
        open={popup === 'relearn'}
        title={t('relearn.title', { id: device?.deviceId ?? '' })}
        description={t('relearn.desc')}
        confirmLabel={t('action.relearn')}
        loading={sendCommand.isPending}
        onConfirm={handleRelearn}
        onCancel={closePopup}
      />
    </>
  );
}
