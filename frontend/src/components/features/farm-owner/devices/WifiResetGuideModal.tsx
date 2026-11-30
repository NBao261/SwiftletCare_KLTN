import { Button, Modal, ModalHeader } from '@/components/ui';
import { compareVersions } from '@/lib/firmwareFlasher';
import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import { devicesDict } from '@/constants/devices.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';

const WIFI_RETRY_SINCE = '2.4.3';

interface WifiResetGuideModalProps {
  device: Pick<DeviceItem, 'deviceId' | 'version'>;
  onClose: () => void;
}

// Nhà yến đổi Wi-Fi: cài lại qua mạng cài đặt mà bộ điều khiển tự phát, không nạp lại firmware (FARM-FR-003b).
// Mạng và trang cài đặt theo firmware/src/wifi/WiFiProvisioner.cpp; mã, Zone và cài đặt của thiết bị giữ nguyên
export default function WifiResetGuideModal({ device, onClose }: WifiResetGuideModalProps): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const network = `SwiftletCare-Setup-${device.deviceId}`;
  // Firmware từ 2.4.3 tự thử lại Wi-Fi cũ mỗi 5 phút; bản cũ hơn phải bật lại nguồn
  const retriesByItself = device.version !== undefined && compareVersions(device.version, WIFI_RETRY_SINCE) >= 0;
  const steps = [
    t('wifiReset.step1', { network }),
    t('wifiReset.step2', { network }),
    t('wifiReset.step3'),
    t('wifiReset.step4'),
  ];

  return (
    <Modal open onClose={onClose} ariaLabel={t('wifiReset.title', { id: device.deviceId })}>
      <div className="flex flex-col gap-5">
        <ModalHeader title={t('wifiReset.title', { id: device.deviceId })} description={t('wifiReset.desc')} />
        <ol className="flex flex-col gap-3">
          {steps.map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-sm text-charcoal">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-graphite/[0.08] text-xs font-semibold">
                {index + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        <p className="rounded-xl bg-climateOrange/10 p-3 text-sm text-charcoal">{t('wifiReset.band')}</p>
        <p className="text-xs text-warmGray">{t(retriesByItself ? 'wifiReset.sameWifi' : 'wifiReset.sameWifiOld')}</p>
        <div className="flex justify-end">
          <Button onClick={onClose}>{t('wifiReset.close')}</Button>
        </div>
      </div>
    </Modal>
  );
}
