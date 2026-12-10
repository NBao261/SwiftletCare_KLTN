// Dữ liệu cũ về cùng một kiểu: tên trường snake_case (kể cả trong metadata), số điện thoại chỉ chữ số. Chạy lại an toàn.
// Mã thiết bị cũ giữ nguyên vì đã nạp vào bo.
import 'dotenv/config'
import mongoose from 'mongoose'
import { connectDB } from '@/config/db.config'
import logger from '@/utils/logger.util'
import { snakeKeys } from '@/utils/dbKeys.util'
import { normalizePhone } from '@/utils/inputRules.util'

const FREE_FIELDS: Record<string, string[]> = {
  auditlogs: ['metadata', 'before', 'after'],
  alerts: ['metadata'],
  coefficientproposals: ['predicted'],
}

export async function migrateDbFormat() {
  const db = mongoose.connection.db!
  const result: Record<string, number> = {}

  // Đi thẳng qua driver: không chạy hook xoá mềm, không đổi updated_at
  for (const [name, fields] of Object.entries(FREE_FIELDS)) {
    const collection = db.collection(name)
    for await (const doc of collection.find({}, { projection: Object.fromEntries(fields.map(field => [field, 1])) })) {
      const changed = Object.fromEntries(fields
        .filter(field => doc[field] != null && JSON.stringify(snakeKeys(doc[field])) !== JSON.stringify(doc[field]))
        .map(field => [field, snakeKeys(doc[field])]))
      if (Object.keys(changed).length === 0) continue
      await collection.updateOne({ _id: doc._id }, { $set: changed })
      result[name] = (result[name] ?? 0) + 1
    }
  }

  for (const name of ['farms', 'houses', 'zones']) {
    const collection = db.collection(name)
    const renamed = await collection.updateMany({ updatedAt: { $exists: true }, updated_at: { $exists: false } }, { $rename: { updatedAt: 'updated_at' } })
    // Bản đã có updated_at mới hơn thì chỉ bỏ trường cũ
    await collection.updateMany({ updatedAt: { $exists: true } }, { $unset: { updatedAt: '' } })
    result[name] = renamed.modifiedCount
  }

  const users = db.collection('users')
  for await (const user of users.find({ phone: { $type: 'string' } }, { projection: { phone: 1 } })) {
    const phone = normalizePhone(user.phone as string)
    if (phone === user.phone) continue
    await users.updateOne({ _id: user._id }, { $set: { phone } })
    result.users = (result.users ?? 0) + 1
  }

  logger.info('[migrate] Định dạng dữ liệu', result)
  return result
}

if (require.main === module) {
  connectDB()
    .then(migrateDbFormat)
    .then(() => mongoose.disconnect())
    .catch((err: Error) => {
      logger.error('[migrate] Failed', { err })
      process.exit(1)
    })
}
