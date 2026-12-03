import { useQuery } from '@tanstack/react-query'
import { loadPdfFonts } from '@/services/print/pdfFonts'

// Font nhúng của bản xem trước và PDF báo cáo (Plus Jakarta Sans, đọc từ tệp trong app một lần): giữ trong cache suốt phiên
export function usePdfFonts() {
  return useQuery({
    queryKey: ['pdf-fonts'],
    queryFn: loadPdfFonts,
    staleTime: Infinity,
    gcTime: Infinity,
  })
}
