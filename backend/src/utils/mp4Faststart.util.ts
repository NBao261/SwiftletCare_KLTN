import { execFile } from 'child_process'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'

// MediaMTX ghi fMP4 (mảnh 1 giây, không có mục lục): trình duyệt tải thẳng từ kho phải đọc từng mảnh mới tua được,
// đoạn 160 MB mở rất lâu hoặc báo lỗi. Đóng gói lại thành MP4 thường, mục lục ở đầu file, không mã hoá lại hình
const REMUX_TIMEOUT_MS = 5 * 60_000
// Luồng hỏng làm ffmpeg in một dòng lỗi mỗi gói: mặc định 1 MB của execFile sẽ giết ffmpeg giữa chừng
const REMUX_MAX_OUTPUT_BYTES = 64 * 1024 * 1024

// Bản đóng gói lại nằm ở thư mục tạm; người gọi xoá sau khi dùng
export function remuxForBrowser(input: string): Promise<string> {
  const output = path.join(os.tmpdir(), `faststart-${process.pid}-${Date.now()}-${path.basename(input)}`)
  return new Promise((resolve, reject) => {
    execFile(
      'ffmpeg',
      ['-v', 'error', '-y', '-i', input, '-map', '0', '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', output],
      { timeout: REMUX_TIMEOUT_MS, maxBuffer: REMUX_MAX_OUTPUT_BYTES },
      error => {
        if (!error) return resolve(output)
        void fs.rm(output, { force: true })
        reject(error)
      },
    )
  })
}

// File fMP4 có hộp moof; MP4 thường thì không
export function isFragmentedMp4(head: Buffer): boolean {
  return head.includes('moof') || head.includes('mvex')
}
