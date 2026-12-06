import { useEffect, useState, type FormEvent } from 'react';
import { Button, Input, Modal } from '@/components/ui';
import { workOrderDict } from '@/constants/workOrders.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useWorkOrderActions } from '@/hooks/farm-owner/useWorkOrders';
import { getApiErrorGroup } from '@/lib/apiError';
import { useToastStore } from '@/stores/toastStore';
import type { WorkOrder } from '@/types';

// Mã thiết bị trên nhãn tối đa 40 ký tự (api-spec)
const DEVICE_ID_MAX_LENGTH = 40;

// Nhận máy thay: gõ mã trên nhãn (web không quét QR), phiếu về đang làm
export default function WorkOrderReceiveModal({ workOrder, onClose }: { workOrder: WorkOrder | null; onClose: () => void }): JSX.Element {
  const { t } = useTranslation(workOrderDict);
  const apiErrorMessage = useApiErrorMessage();
  const push = useToastStore(state => state.push);
  const { receiveReplacement } = useWorkOrderActions();
  const [deviceId, setDeviceId] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  // Popup không unmount giữa các lần mở: xoá mã cũ mỗi lần mở
  useEffect(() => {
    if (!workOrder) return;
    setDeviceId('');
    setError(undefined);
  }, [workOrder]);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!workOrder) return;
    const trimmed = deviceId.trim();
    if (!trimmed) {
      setError(t('done.errorRequired'));
      return;
    }
    receiveReplacement.mutate(
      { workOrder, deviceId: trimmed },
      {
        onSuccess: () => {
          push(t('receive.done'));
          onClose();
        },
        // Backend không trả mã lỗi riêng cho nhãn sai: xung đột thì nói thêm câu này
        onError: receiveError => {
          const message = apiErrorMessage(receiveError);
          setError(getApiErrorGroup(receiveError) === 'conflict' ? `${message} ${t('receive.wrongDevice')}` : message);
        },
      },
    );
  }

  return (
    <Modal open={Boolean(workOrder)} onClose={onClose} title={t('receive.title')} closeOnBackdrop={!receiveReplacement.isPending}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <Input
          id="work-order-replacement-device"
          label={t('receive.label')}
          placeholder={t('receive.placeholder')}
          maxLength={DEVICE_ID_MAX_LENGTH}
          autoComplete="off"
          value={deviceId}
          error={error}
          onChange={event => {
            setDeviceId(event.target.value);
            setError(undefined);
          }}
        />
        <p className="-mt-3 text-xs text-warmGray">{t('receive.hint')}</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={receiveReplacement.isPending}>{t('form.cancel')}</Button>
          <Button type="submit" loading={receiveReplacement.isPending}>{t('action.receive')}</Button>
        </div>
      </form>
    </Modal>
  );
}
