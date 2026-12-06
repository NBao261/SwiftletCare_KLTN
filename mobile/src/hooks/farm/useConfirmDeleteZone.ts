import { Alert as NativeAlert } from 'react-native'
import { useDeleteZone } from '@/hooks/farm/useDeleteZone'
import type { Zone } from '@/types'
import { getStructureErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'

// Hỏi rồi xoá mềm một khu vực (FARM-FR-002), dùng chung cho mục Thông tin khu vực và khung Thông tin nhà; xoá xong gọi onDeleted kèm
// câu báo, lỗi thì hiện hộp thoại "Không xoá được"
export function useConfirmDeleteZone() {
  const deleteZone = useDeleteZone()

  const confirmDelete = (zone: Zone, onDeleted: (message: string) => void) =>
    NativeAlert.alert(
      t('Xoá khu vực?'),
      t('{zone} sẽ bị ẩn; dữ liệu cũ vẫn được giữ. Cảnh báo chưa xử lý được đóng, phiếu công việc chưa xong bị huỷ.', {
        zone: zone.name,
      }),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Xoá'),
          style: 'destructive',
          onPress: () =>
            deleteZone.mutate(zone._id, {
              onSuccess: () => onDeleted(t('Đã xoá khu vực {zone}', { zone: zone.name })),
              onError: error => NativeAlert.alert(t('Không xoá được'), getStructureErrorMessage(error, 'zone')),
            }),
        },
      ],
    )

  // Khu vực đang xoá (để nút xoá của đúng khu vực đó quay chờ); không xoá thì undefined
  const deletingZoneId = deleteZone.isPending ? deleteZone.variables : undefined

  return { confirmDelete, deletingZoneId }
}
