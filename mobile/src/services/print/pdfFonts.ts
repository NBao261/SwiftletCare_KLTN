import { Asset } from 'expo-asset'
import { File } from 'expo-file-system'
import type { PdfFonts } from '@/utils/healthReportHtml.utils'

// Tệp font của app (Plus Jakarta Sans, OFL), cùng font bản PDF của web: nhúng vào HTML để PDF ra đúng dấu tiếng Việt và giống web
const FONT_MODULES = {
  regular: require('@/assets/fonts/PlusJakartaSans-Regular.ttf'),
  bold: require('@/assets/fonts/PlusJakartaSans-Bold.ttf'),
} as const

// Đọc một font đóng gói trong app ra base64
async function readFontBase64(moduleId: number): Promise<string> {
  const asset = Asset.fromModule(moduleId)
  await asset.downloadAsync()
  if (!asset.localUri) throw new Error('FONT_UNAVAILABLE')
  return new File(asset.localUri).base64()
}

let cachedFonts: Promise<PdfFonts | null> | null = null

// Font nhúng cho PDF báo cáo, đọc một lần mỗi lần mở app; đọc lỗi thì null (PDF dùng font của máy, vẫn in được) và lần sau thử lại
export function loadPdfFonts(): Promise<PdfFonts | null> {
  cachedFonts ??= Promise.all([readFontBase64(FONT_MODULES.regular), readFontBase64(FONT_MODULES.bold)])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error: unknown) => {
      console.warn('Không đọc được font cho PDF', error)
      cachedFonts = null
      return null
    })
  return cachedFonts
}
