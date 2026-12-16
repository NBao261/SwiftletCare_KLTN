import { useMutation } from '@tanstack/react-query'
import { File } from 'expo-file-system'
import { printToFileAsync } from 'expo-print'
import { loadPdfFonts } from '@/services/print/pdfFonts'
import { cacheFileNamed, shareFile } from '@/services/share/shareFile'
import { shareHealthDaysCsv } from '@/services/share/shareHealthDaysCsv'
import type { HouseHealthReport } from '@/types'
import { buildHealthReportHtml, getHealthReportPdfFileName } from '@/utils/healthReportHtml.utils'

// Khổ A4 dọc theo điểm in (1/72 inch), như bản PDF của web
const A4_WIDTH_PT = 595
const A4_HEIGHT_PT = 842

// Chia sẻ báo cáo sức khỏe ra ngoài app (EXPERT-FR-005, 013; trên web là tải PDF, CSV). PDF cùng khung và tên tệp bản web
// (user, 01/12/2026): dựng HTML có nhúng font Plus Jakarta Sans, in A4 (expo-print), đổi tên thành "bao-cao-suc-khoe-<từ>_<đến>.pdf"
// rồi mở bảng chia sẻ của máy (Zalo, email, lưu tệp…). CSV là các ngày của kỳ báo cáo từ backend
export function useShareHealthReport() {
  return useMutation({
    mutationFn: async ({ report, format }: { report: HouseHealthReport; format: 'pdf' | 'csv' }) => {
      if (format === 'pdf') {
        const fonts = await loadPdfFonts()
        const { uri } = await printToFileAsync({
          html: buildHealthReportHtml(report, fonts),
          width: A4_WIDTH_PT,
          height: A4_HEIGHT_PT,
        })
        const target = cacheFileNamed(getHealthReportPdfFileName(report))
        await new File(uri).move(target)
        await shareFile(target.uri, 'application/pdf', 'com.adobe.pdf')
        return
      }
      await shareHealthDaysCsv({ houseId: report.house_id }, report.period_start, report.period_end)
    },
  })
}
