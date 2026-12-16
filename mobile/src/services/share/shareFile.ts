import { File, Paths } from 'expo-file-system'
import { isAvailableAsync, shareAsync } from 'expo-sharing'

// Mở bảng chia sẻ của máy (Zalo, email, lưu tệp…) cho một tệp đã có
export async function shareFile(uri: string, mimeType: string, uti: string): Promise<void> {
  if (!(await isAvailableAsync())) throw new Error('SHARING_UNAVAILABLE')
  await shareAsync(uri, { mimeType, UTI: uti })
}

// Tệp trong bộ nhớ đệm mang đúng tên cần chia sẻ (xoá tệp cũ cùng tên nếu còn)
export function cacheFileNamed(fileName: string): File {
  const file = new File(Paths.cache, fileName)
  if (file.exists) file.delete()
  return file
}

// Ghi nội dung CSV ra tệp đúng tên rồi mở bảng chia sẻ của máy
export async function shareCsvFile(fileName: string, content: string): Promise<void> {
  const file = cacheFileNamed(fileName)
  file.create()
  file.write(content)
  await shareFile(file.uri, 'text/csv', 'public.comma-separated-values-text')
}
