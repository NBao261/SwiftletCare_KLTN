import { useMutation } from '@tanstack/react-query'
import { shareCsvFile } from '@/services/share/shareFile'
import { getVietnamDate } from '@/utils/date.utils'

// Chia sẻ CSV các lần thu đang xem, như nút xuất CSV của trang Thu hoạch trên web; nội dung do buildHarvestCsv dựng sẵn
export function useShareHarvestCsv() {
  return useMutation({
    mutationFn: (content: string) => shareCsvFile(`thu-hoach-${getVietnamDate()}.csv`, content),
  })
}
