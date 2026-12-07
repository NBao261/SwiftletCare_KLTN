// ProposalRejectModal.tsx: Modal từ chối đề xuất (hệ số mờ, sửa tham số) kèm lý do; chuyên gia hoặc chủ nhà yến (trại không có chuyên gia) dùng chung

import NoteActionModal from '@/components/ui/NoteActionModal';
import { t } from '@/i18n';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
  isSubmitting?: boolean;
  // Mặc định là từ chối đề xuất hệ số mờ
  title?: string;
}

export default function ProposalRejectModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting = false,
  title,
}: Props): JSX.Element {
  return (
    <NoteActionModal
      open={isOpen}
      onClose={onClose}
      title={title ?? t('Từ chối đề xuất hệ số mờ')}
      label={t('Lý do từ chối')}
      placeholder={t('VD: Biên độ ẩm quá hẹp có thể gây bật tắt bơm liên tục trong mùa khô...')}
      hint={t('Lý do được lưu cùng đề xuất để mọi người hiểu vì sao không áp dụng.')}
      submitLabel="Xác nhận từ chối"
      required
      minLength={1}
      emptyMessage={t('Ghi lý do trước khi từ chối.')}
      danger
      loading={isSubmitting}
      onSubmit={(note) => void onConfirm(note)}
    />
  );
}
