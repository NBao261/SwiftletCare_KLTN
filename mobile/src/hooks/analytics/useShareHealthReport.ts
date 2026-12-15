import { useMutation } from '@tanstack/react-query'
import { File, Paths } from 'expo-file-system'
import { printToFileAsync } from 'expo-print'
import { isAvailableAsync, shareAsync } from 'expo-sharing'
import { healthReportApi } from '@/services/api/healthReport.api'
import { loadPdfFonts } from '@/services/print/pdfFonts'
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

async function shareFile(uri: string, mimeType: string, uti: string): Promise<void> {
  if (!(await isAvailableAsync())) throw new Error('SHARING_UNAVAILABLE')
  await shareAsync(uri, { mimeType, UTI: uti })
}

// Tệp trong bộ nhớ đệm mang đúng tên cần chia sẻ (xoá tệp cũ cùng tên nếu còn)
function cacheFileNamed(fileName: string): File {
  const file = new File(Paths.cache, fileName)
  if (file.exists) file.delete()
  return file
}

// CSV các ngày của một nhà trong from…to từ backend, rồi mở bảng chia sẻ của máy
async function shareDaysCsv(houseId: string, from: string, to: string): Promise<void> {
  const response = await healthReportApi.getDaysCsv(houseId, from, to, getCurrentLanguage())
  const file = cacheFileNamed(csvFileNameOf(from, to))
  file.create()
  file.write(response.data)
  await shareFile(file.uri, 'text/csv', 'public.comma-separated-values-text')
}

// Chia sẻ CSV của khoảng ngày đang xem ở danh sách Các ngày (EXPERT-FR-013), như nút tải CSV của web
export function useShareHealthDays() {
  return useMutation({
    mutationFn: ({ houseId, from, to }: { houseId: string; from: string; to: string }) => shareDaysCsv(houseId, from, to),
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
      await shareDaysCsv(report.house_id, report.period_start, report.period_end)
    },
  })
}
