import { useMutation } from '@tanstack/react-query'
import { File } from 'expo-file-system'
import { printToFileAsync } from 'expo-print'
import { healthReportApi, type HealthScope } from '@/services/api/healthReport.api'
import { loadPdfFonts } from '@/services/print/pdfFonts'
import { cacheFileNamed, shareCsvFile, shareFile } from '@/services/share/shareFile'
import type { HouseHealthReport } from '@/types'
import { buildHealthReportHtml, getHealthReportPdfFileName } from '@/utils/healthReportHtml.utils'
import { getCurrentLanguage } from '@/utils/i18n.utils'

// Khổ A4 dọc theo điểm in (1/72 inch), như bản PDF của web
const A4_WIDTH_PT = 595
const A4_HEIGHT_PT = 842

// Tên tệp CSV không có ký tự lạ: "bao-cao-<từ ngày>-<đến ngày>.csv"
function csvFileNameOf(from: string, to: string): string {
  return `bao-cao-${from}-${to}.csv`
}

// CSV các ngày của một nhà hoặc mọi nhà của farm trong from…to từ backend, rồi mở bảng chia sẻ của máy
async function shareDaysCsv(scope: HealthScope, from: string, to: string): Promise<void> {
  const response = await healthReportApi.getDaysCsv(scope, from, to, getCurrentLanguage())
  await shareCsvFile(csvFileNameOf(from, to), response.data)
}

// Chia sẻ CSV của khoảng ngày đang xem ở danh sách Các ngày (EXPERT-FR-013), như nút tải CSV của web
export function useShareHealthDays() {
  return useMutation({
    mutationFn: ({ from, to, ...scope }: HealthScope & { from: string; to: string }) => shareDaysCsv(scope, from, to),
  })
}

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
      await shareDaysCsv({ houseId: report.house_id }, report.period_start, report.period_end)
    },
  })
}
