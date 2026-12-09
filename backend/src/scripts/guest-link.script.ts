// In link xem camera không cần đăng nhập (cho người hướng dẫn) của mỗi camera đang chạy. Không ghi vào database
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '@/config/db.config'
import { CameraNode, IN_SERVICE } from '@/models/device.model'
import { guestCode } from '@/services/stream.service'
import logger from '@/utils/logger.util'

if (require.main === module) {
  connectDB()
    .then(() => CameraNode.find(IN_SERVICE).select('device_id').lean())
    .then(cameras => {
      const base = process.env.APP_PUBLIC_URL ?? 'http://localhost:5173'
      for (const camera of cameras) console.log(`${camera.device_id}  ${base}/live/${guestCode(String(camera._id))}`)
    })
    .then(() => mongoose.disconnect())
    .catch((err: Error) => {
      logger.error('[guest-link] Failed', { err })
      process.exit(1)
    })
}
