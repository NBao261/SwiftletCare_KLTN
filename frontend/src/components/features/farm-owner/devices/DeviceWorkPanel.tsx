import { Link, useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useRetryOta } from '@/hooks/shared/useDevices';
import { useToastStore } from '@/stores/toastStore';
import { deviceWork, type DeviceOpenItems } from '@/components/features/farm-owner/devices/deviceWork';
import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import { DEVICE_SETUP_PATH, resumeSetupState } from '@/components/features/farm-owner/onboarding/deviceSetupState';
import { devicesDict } from '@/constants/devices.i18n';
import { canAccessPath, DEVICE_SETUP_ROLES } from '@/constants/roles';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { localizeWorkOrderTitle } from '@/lib/helpers';
import { useLanguageStore } from '@/stores/languageStore';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/authStore';

// Tối đa ngần này việc hiện trên thẻ; còn lại xem ở trang Cảnh báo và Phiếu công việc
const MAX_OPEN_ROWS = 3;
const ALERTS_PATH = '/alerts';
const WORK_ORDERS_PATH = '/work-orders';

interface OpenRow {
  key: string;
  kind: string;
  title: string;
  detail: string;
  // Role không vào được trang đích thì dòng chỉ là chữ, không có đường dẫn
  to?: string;
}

interface DeviceWorkPanelProps {
  device: DeviceItem;
  // Trang trại của thiết bị: "Thiết lập lại" mở trang thiết lập với đúng vị trí của thiết bị
  farmId?: string;
  items: DeviceOpenItems;
}

// Trên thẻ thiết bị: một câu việc cần làm theo tình trạng, và các cảnh báo, Work Order còn mở của thiết bị đó
export default function DeviceWorkPanel({ device, farmId, items }: DeviceWorkPanelProps): JSX.Element | null {
  const { t, ago } = useTranslation(devicesDict);
  const lang = useLanguageStore(state => state.lang);
  const navigate = useNavigate();
  const role = useAuthStore(state => state.user?.role);
  const canSetUp = usePermission(...DEVICE_SETUP_ROLES);
  // Gửi lại bản Quản trị viên đã gửi: Farm Owner và Kỹ thuật viên của nhà (backend kiểm nhà)
  const canRetryOta = usePermission('FARM_OWNER', 'FARM_TECHNICIAN');
  const retryOta = useRetryOta();
  const push = useToastStore(state => state.push);
  const apiErrorMessage = useApiErrorMessage();
  const work = deviceWork(device);

  const alertTarget = canAccessPath(role, ALERTS_PATH);
  const workOrderTarget = canAccessPath(role, WORK_ORDERS_PATH);
  const rows: OpenRow[] = [
    ...items.alerts.map(alert => ({
      key: `alert-${alert._id}`,
      kind: t('open.kindAlert'),
      title: t(`alertType.${alert.type}`),
      detail: ago(alert.created_at),
      to: alertTarget ? `${ALERTS_PATH}?highlight=${alert._id}` : undefined,
    })),
    ...items.workOrders.map(workOrder => ({
      key: `work-order-${workOrder._id}`,
      kind: t('open.kindWorkOrder'),
      title: localizeWorkOrderTitle(workOrder, lang),
      detail: `${t(`workOrderStatus.${workOrder.status}`)} · ${workOrder.assignee?.full_name ?? t('open.unassigned')}`,
      to: workOrderTarget ? WORK_ORDERS_PATH : undefined,
    })),
  ];
  if (!work && rows.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {work && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm',
            work.tone === 'warn' ? 'border border-climateOrange/40 bg-climateOrange/[0.06] text-charcoal' : 'bg-warmGray/10 text-warmGray',
          )}
        >
          <p>{t(work.key, { time: ago(device.lastHeartbeat), version: work.version ?? '', percent: work.percent ?? 0 })}{work.cause && ` ${t(work.cause)}`}</p>
          {work.percent !== undefined && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-warmGray/20" role="progressbar" aria-valuenow={work.percent} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-accent-600 transition-[width] duration-300" style={{ width: `${work.percent}%` }} />
            </div>
          )}
          {work.canSetUpAgain && canSetUp && (
            <Button variant="secondary" size="sm" onClick={() => navigate(DEVICE_SETUP_PATH, { state: farmId ? resumeSetupState(device, farmId) : undefined })}>{t('work.setUpAgain')}</Button>
          )}
          {work.canRetryOta && canRetryOta && (
            <Button
              variant="secondary"
              size="sm"
              loading={retryOta.isPending}
              onClick={() => retryOta.mutate(device.id, {
                onSuccess: () => push(t('work.otaRetried', { version: work.version ?? '' }), 'success'),
                onError: error => push(apiErrorMessage(error, t('work.otaRetryFailed')), 'error'),
              })}
            >
              {t('work.otaRetry')}
            </Button>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <section>
          <h3 className="text-body font-bold text-charcoal">{t('open.title')}</h3>
          <ul className="mt-1 divide-y divide-warmGray/10 border-y border-warmGray/10">
            {rows.slice(0, MAX_OPEN_ROWS).map(row => (
              <li key={row.key} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5 text-small">
                <span className="min-w-0">
                  <span className="text-warmGray">{row.kind}: </span>
                  {row.to
                    ? <Link to={row.to} className="font-semibold text-charcoal underline-offset-2 hover:underline">{row.title}</Link>
                    : <span className="font-semibold text-charcoal">{row.title}</span>}
                </span>
                <span className="text-small text-warmGray">{row.detail}</span>
              </li>
            ))}
          </ul>
          {rows.length > MAX_OPEN_ROWS && <p className="mt-2 text-small text-warmGray">{t('open.more', { n: rows.length - MAX_OPEN_ROWS })}</p>}
        </section>
      )}
    </div>
  );
}
