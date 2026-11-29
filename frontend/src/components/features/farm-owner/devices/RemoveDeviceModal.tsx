import NoteActionModal from '@/components/ui/NoteActionModal';
import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import { devicesDict } from '@/constants/devices.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useDecommissionDevice } from '@/hooks/shared/useDevices';
import { useToastStore } from '@/stores/toastStore';

interface RemoveDeviceModalProps {
  // Thẻ thiết bị (trang Thiết bị) hay hàng bảng của Zone / nhà (trang Trang trại) đều có đủ 4 trường này
  device: Pick<DeviceItem, 'id' | 'deviceId' | 'type' | 'status'>;
  onClose: () => void;
}

// Gỡ bộ điều khiển hoặc camera đếm chim; khôi phục được trong 24 giờ; thiết bị ONLINE thì cảnh báo trước rồi gửi force
export default function RemoveDeviceModal({ device, onClose }: RemoveDeviceModalProps): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const decommission = useDecommissionDevice();
  const push = useToastStore(state => state.push);
  const apiErrorMessage = useApiErrorMessage();
  const isOnline = device.status === 'ONLINE';
  const isCamera = device.type === 'camera';

  function handleSubmit(reason: string): void {
    decommission.mutate({ kind: device.type, nodeId: device.id, reason, force: isOnline }, {
      onSuccess: () => {
        push(t('remove.done', { id: device.deviceId }));
        onClose();
      },
      onError: error => push(apiErrorMessage(error, t('remove.failed')), 'error'),
    });
  }

  const onlineHint = isCamera ? 'remove.hintOnlineCamera' : 'remove.hintOnline';
  return (
    <NoteActionModal
      open
      onClose={onClose}
      title={t(isCamera ? 'remove.titleCamera' : 'remove.title', { id: device.deviceId })}
      label={t('remove.reason')}
      placeholder={t(isCamera ? 'remove.reasonPlaceholderCamera' : 'remove.reasonPlaceholder')}
      hint={t(isOnline ? onlineHint : 'remove.hint')}
      submitLabel={t('remove.submit')}
      required
      maxLength={500}
      emptyMessage={t('form.reasonEmpty')}
      danger
      loading={decommission.isPending}
      onSubmit={handleSubmit}
    />
  );
}
