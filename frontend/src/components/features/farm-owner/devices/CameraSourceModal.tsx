import { Button, Modal, ModalHeader } from '@/components/ui';
import CameraSourceForm from '@/components/features/farm-owner/devices/CameraSourceForm';
import { devicesDict } from '@/constants/devices.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useUpdateCameraSource } from '@/hooks/farm-owner/useCameraSource';

interface Props {
  camera: { id: string; deviceId: string } | undefined;
  onClose: () => void;
}

// Đổi địa chỉ camera IP từ trang thiết bị
export default function CameraSourceModal({ camera, onClose }: Props): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const update = useUpdateCameraSource(camera?.id ?? '');
  const title = t('source.title', { id: camera?.deviceId ?? '' });

  return (
    <Modal open={!!camera} onClose={update.isPending ? () => undefined : onClose} size="lg" ariaLabel={title}>
      <div className="flex flex-col gap-5">
        <ModalHeader title={title} description={t('source.description')} />
        {camera && (
          <CameraSourceForm showStatus cameraId={camera.id} update={update} submitLabel={t('source.save')} onSaved={onClose}
            secondary={<Button variant="secondary" onClick={onClose} disabled={update.isPending}>{t('source.cancel')}</Button>} />
        )}
      </div>
    </Modal>
  );
}
