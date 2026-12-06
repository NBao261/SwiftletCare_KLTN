// ProposalRejectModal.tsx: Modal từ chối đề xuất (hệ số mờ, sửa tham số) kèm lý do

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
      label={t('Lý do từ chối chuyên môn')}
      placeholder={t('VD: Biên độ ẩm quá hẹp có thể gây bật tắt bơm liên tục trong mùa khô...')}
      hint={t('Ghi lý do từ chối để chủ nhà yến biết cần chỉnh gì.')}
      submitLabel="Xác nhận từ chối"
      required
      minLength={1}
      emptyMessage={t('Bắt buộc phải ghi rõ lý do chuyên môn khi từ chối đề xuất.')}
      danger
      loading={isSubmitting}
      onSubmit={(note) => void onConfirm(note)}
    />
  );
}
