import { healthReportApi, type HealthScope } from '@/services/api/healthReport.api'
import { shareCsvFile } from '@/services/share/shareFile'
import { getCurrentLanguage } from '@/utils/i18n.utils'

// Tên tệp CSV không có ký tự lạ: "bao-cao-<từ ngày>-<đến ngày>.csv"
function csvFileNameOf(from: string, to: string): string {
  return `bao-cao-${from}-${to}.csv`
}

// CSV các ngày của một nhà hoặc mọi nhà của farm trong from…to từ backend, rồi mở bảng chia sẻ của máy
export async function shareHealthDaysCsv(scope: HealthScope, from: string, to: string): Promise<void> {
  const response = await healthReportApi.getDaysCsv(scope, from, to, getCurrentLanguage())
  await shareCsvFile(csvFileNameOf(from, to), response.data)
}
