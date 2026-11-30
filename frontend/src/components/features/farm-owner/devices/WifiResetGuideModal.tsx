import { useState } from 'react';
import { Button, ErrorNotice, Input, Modal, ModalHeader } from '@/components/ui';
import { compareVersions } from '@/lib/firmwareFlasher';
import { formatDateTime } from '@/lib/i18n';
import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import { canChangeWifiRemotely, validateWifiChange } from '@/components/features/farm-owner/devices/wifiChange';
import { devicesDict } from '@/constants/devices.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useChangeDeviceWifi } from '@/hooks/shared/useDevices';
import type { SensorNode } from '@/types';

const WIFI_RETRY_SINCE = '2.4.3';

interface WifiResetGuideModalProps {
  device: Pick<DeviceItem, 'id' | 'deviceId' | 'version'>;
  // bản ghi đầy đủ của bộ điều khiển: Wi-Fi đang dùng và lần đổi từ xa gần nhất
  node?: SensorNode;
  onClose: () => void;
}

// Nhà yến đổi Wi-Fi (FARM-FR-003b): bộ điều khiển còn kết nối thì đổi từ xa, mất kết nối thì cài lại
// qua mạng cài đặt nó tự phát (firmware/src/wifi/WiFiProvisioner.cpp); mã, Zone và cài đặt giữ nguyên
export default function WifiResetGuideModal({ device, node, onClose }: WifiResetGuideModalProps): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const network = `SwiftletCare-Setup-${device.deviceId}`;
  // Firmware từ 2.4.3 tự thử lại Wi-Fi cũ mỗi 5 phút; bản cũ hơn phải bật lại nguồn
  const retriesByItself = device.version !== undefined && compareVersions(device.version, WIFI_RETRY_SINCE) >= 0;
  const remote = canChangeWifiRemotely(node);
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
        {remote && node && <RemoteWifiChange node={node} />}
        {remote && <h3 className="text-sm font-semibold text-charcoal">{t('wifiChange.offlineTitle')}</h3>}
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
          <Button variant={remote ? 'secondary' : 'primary'} onClick={onClose}>{t('wifiReset.close')}</Button>
        </div>
      </div>
    </Modal>
  );
}

// Đổi Wi-Fi khi bộ điều khiển còn kết nối: nó thử Wi-Fi mới, không vào được thì quay lại Wi-Fi cũ
function RemoteWifiChange({ node }: { node: SensorNode }): JSX.Element {
  const { t } = useTranslation(devicesDict);
  const apiErrorMessage = useApiErrorMessage();
  const change = useChangeDeviceWifi(node._id);
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const error = validateWifiChange(ssid, password);
  const last = node.wifi_change;

  function send(): void {
    setSubmitted(true);
    if (error) return;
    change.mutate({ ssid, password }, { onSuccess: () => { setPassword(''); setSubmitted(false); } });
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-graphite/10 p-4">
      <div>
        <h3 className="text-sm font-semibold text-charcoal">{t('wifiChange.title')}</h3>
        <p className="text-xs text-warmGray">
          {node.wifi_ssid ? t('wifiChange.current', { ssid: node.wifi_ssid }) : t('wifiChange.desc')}
        </p>
      </div>
      {last && (
        <p className="text-sm text-charcoal" role="status">
          {t(`wifiChange.status.${last.status}`, { ssid: last.ssid, time: formatDateTime(last.finished_at ?? last.requested_at) })}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('wifiChange.ssid')} value={ssid} maxLength={32} autoComplete="off"
          onChange={event => setSsid(event.target.value)}
          error={submitted && error === 'wifiChange.errSsid' ? t(error) : undefined} />
        <Input label={t('wifiChange.password')} type="password" value={password} maxLength={63} autoComplete="new-password"
          onChange={event => setPassword(event.target.value)}
          error={submitted && error === 'wifiChange.errPassword' ? t(error) : undefined} />
      </div>
      <p className="text-xs text-warmGray">{t('wifiChange.hint')}</p>
      {change.isError && <ErrorNotice>{apiErrorMessage(change.error, undefined, { 409: t('wifiChange.errOffline'), 503: t('wifiChange.errOffline') })}</ErrorNotice>}
      <div className="flex justify-end">
        <Button onClick={send} loading={change.isPending}>
          {t('wifiChange.send')}
        </Button>
      </div>
    </section>
  );
}
