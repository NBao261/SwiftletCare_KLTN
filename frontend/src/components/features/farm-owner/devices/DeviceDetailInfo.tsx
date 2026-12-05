import type { ReactNode } from 'react';

import { Badge } from '@/components/ui';
import DeviceWorkPanel from '@/components/features/farm-owner/devices/DeviceWorkPanel';
import { uptimeParts, type DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import { NO_OPEN_ITEMS, type DeviceOpenItems } from '@/components/features/farm-owner/devices/deviceWork';
import { isUnexpectedReset, resetReasonKey } from '@/components/features/farm-owner/devices/resetReason';
import { CAMERA_STATUS_TONE } from '@/components/features/farm-owner/devices/CameraSourceModal';
import { NO_VALUE } from '@/constants/display';
import { devicesDict } from '@/constants/devices.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { cn } from '@/lib/cn';
import { wifiQuality } from '@/lib/helpers';

const BYTES_PER_KILOBYTE = 1024;

interface DeviceDetailInfoProps {
  device: DeviceItem;
  // Tên Zone của node cảm biến; camera thuộc cả nhà
  zoneName?: string;
  // Cảnh báo thiết bị và Work Order còn mở của thiết bị này
  items?: DeviceOpenItems;
}

// Thông tin 1 thiết bị trong khung chi tiết: việc đang mở, trạng thái, kết nối, mạng
export default function DeviceDetailInfo({ device, zoneName, items = NO_OPEN_ITEMS }: DeviceDetailInfoProps): JSX.Element {
  const { t, num, day, ago, dateTime } = useTranslation(devicesDict);
  const isSensor = device.type === 'sensor';
  const quality = wifiQuality(device.rssi);
  const uptime = isSensor ? uptimeParts(device.bootedAt) : undefined;
  const resetKey = isSensor ? resetReasonKey(device.resetReason) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <DeviceWorkPanel device={device} items={items} />

      <div className="flex flex-col gap-5">
        <InfoSection title={t('detail.sectionStatus')}>
          <InfoRow keep label={t('detail.location')} value={isSensor ? zoneName ?? NO_VALUE : t('detail.wholeHouse')} />
          <InfoRow keep label={t(isSensor ? 'device.firmware' : 'device.model')} value={device.version ? `v${device.version}` : NO_VALUE} />
          <InfoRow label={t('detail.activated')} value={day(device.registeredAt)} />
          {!isSensor && (
            <InfoRow
              keep
              label={t('detail.cameraStatus')}
              // Câu trạng thái dài thì xuống dòng trong cột hẹp thay vì bị cắt "…"
              value={<Badge tone={device.cameraStatus ? CAMERA_STATUS_TONE[device.cameraStatus] : 'neutral'} className="rounded-xl">
                <span>{t(device.cameraStatus ? `cameraStatus.${device.cameraStatus}` : 'cameraStatus.unknown')}</span>
              </Badge>}
            />
          )}
        </InfoSection>
        <InfoSection title={t('detail.sectionHeartbeat')}>
          <InfoRow
            keep
            label={t('detail.lastHeartbeat')}
            value={ago(device.lastHeartbeat)}
            sub={device.lastHeartbeat ? dateTime(device.lastHeartbeat) : undefined}
          />
          <InfoRow label={t('detail.bootedAt')} value={device.bootedAt ? dateTime(device.bootedAt) : NO_VALUE} />
          <InfoRow label={t('detail.uptime')} value={uptime ? t('detail.uptimeValue', uptime) : NO_VALUE} />
          <InfoRow label={t('detail.lastReset')} value={resetKey ? t(resetKey) : NO_VALUE} warn={isUnexpectedReset(device.resetReason)} />
          <InfoRow
            label={t('detail.freeHeap')}
            value={device.freeHeap !== undefined ? t('detail.freeHeapValue', { kb: num(device.freeHeap / BYTES_PER_KILOBYTE) }) : NO_VALUE}
          />
        </InfoSection>
        {/* Thiết bị chưa kết nối lần nào: không có Wi-Fi, IP nên bỏ cả nhóm (FO-04) */}
        {(device.ip || (quality && device.rssi !== undefined)) && <InfoSection title={t('detail.sectionNetwork')}>
          <InfoRow
            label={t('detail.wifi')}
            value={quality && device.rssi !== undefined ? `${device.rssi} dBm · ${t(`wifi.${quality}`)}` : NO_VALUE}
          />
          <InfoRow label={t('detail.ip')} value={device.ip ?? NO_VALUE} />
        </InfoSection>}
      </div>
    </div>
  );
}

// Cùng kiểu khung chi tiết của Admin: tiêu đề nhóm, rồi các dòng nhãn trái / giá trị phải kẻ vạch giữa dòng
function InfoSection({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section>
      <h3 className="text-body font-bold text-charcoal">{title}</h3>
      <dl className="mt-1 divide-y divide-warmGray/10 border-y border-warmGray/10">{children}</dl>
    </section>
  );
}

// Hàng không có số (chỉ "_") thì không vẽ, trừ hàng luôn cần thấy (vị trí, phiên bản, kết nối cuối)
function InfoRow({ label, value, sub, keep = false, warn = false }: { label: string; value: ReactNode; sub?: string; keep?: boolean; warn?: boolean }): JSX.Element | null {
  if (value === NO_VALUE && !sub && !keep) return null;
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-small">
      <dt className="shrink-0 text-warmGray">{label}</dt>
      <dd className={cn('min-w-0 text-right font-semibold', value === NO_VALUE ? 'font-normal text-warmGray' : warn ? 'text-climateOrange' : 'text-charcoal')}>
        {value}
        {sub && <span className="block font-normal text-charcoal">{sub}</span>}
      </dd>
    </div>
  );
}
