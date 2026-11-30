// Một lần sau khi triển khai việc dọn thông báo lúc xoá: dọn thông báo của farm, nhà, Zone đã xoá từ trước. Chạy lại an toàn
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '@/config/db.config'
import { Farm } from '@/models/farm.model'
import { House, Zone } from '@/models/houseZone.model'
import { purgeNotificationsOfPlace } from '@/services/notification.service'
import logger from '@/utils/logger.util'

export async function migrateDeletedPlaceNotifications(): Promise<number> {
  // is_deleted có trong bộ lọc nên hook xoá mềm không giấu các bản ghi này
  const [farmIds, houseIds, zoneIds] = await Promise.all([
    Farm.find({ is_deleted: true }).distinct('_id'),
    House.find({ is_deleted: true }).distinct('_id'),
    Zone.find({ is_deleted: true }).distinct('_id'),
  ])
  let removed = await purgeNotificationsOfPlace({ houseIds, zoneIds })
  for (const farmId of farmIds) removed += await purgeNotificationsOfPlace({ farmId, houseIds: [], zoneIds: [] })
  logger.info(`[migrate] xoá ${removed} thông báo của ${farmIds.length} farm, ${houseIds.length} nhà, ${zoneIds.length} Zone đã xoá`)
  return removed
}

if (require.main === module) {
  connectDB()
    .then(migrateDeletedPlaceNotifications)
    .then(() => mongoose.disconnect())
    .catch((err: Error) => {
      logger.error('[migrate] Failed', { err })
      process.exit(1)
    })
}
