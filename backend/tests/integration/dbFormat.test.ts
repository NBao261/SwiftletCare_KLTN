import mongoose, { Types } from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { migrateDbFormat } from '@/scripts/migrate-db-format.script'
import { logAction } from '@/services/auditLog.service'
import { User } from '@/models/user.model'

let mongod: MongoMemoryServer
beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
})
afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})

const db = () => mongoose.connection.db!

describe('one stored format', () => {
  it('writes snake_case audit keys and plain digit phones', async () => {
    const zoneId = new Types.ObjectId()
    await logAction(undefined, 'LOGIN', 'user', undefined, { zoneId, before: { by_severity: { CRITICAL: true } }, items: [{ newNodeId: 'node_001' }] })
    const entry = await db().collection('auditlogs').findOne({ action: 'LOGIN' })
    expect(entry!.metadata).toEqual({ zone_id: zoneId, before: { by_severity: { CRITICAL: true } }, items: [{ new_node_id: 'node_001' }] })

    const user = await User.create({ email: 'p@test.vn', full_name: 'P', password_hash: 'x', phone: '(+84) 901-234 567' })
    expect(user.phone).toBe('0901234567')
  })

  it('moves old documents to the same format and is safe to re-run', async () => {
    const newer = new Date('2026-12-01T00:00:00Z')
    await db().collection('alerts').insertOne({ metadata: { sessionDate: '2026-12-01', predicted: { minutesAhead: 20 } } })
    await db().collection('coefficientproposals').insertOne({ predicted: { inRangeNow: 91 } })
    await db().collection('farms').insertMany([
      { name: 'old', updatedAt: new Date('2026-11-01') },
      { name: 'both', updatedAt: new Date('2026-11-01'), updated_at: newer },
    ])
    await db().collection('users').insertOne({ email: 'old@test.vn', phone: '0901 234 567' })

    await migrateDbFormat()

    expect((await db().collection('alerts').findOne({}))!.metadata).toEqual({ session_date: '2026-12-01', predicted: { minutes_ahead: 20 } })
    expect((await db().collection('coefficientproposals').findOne({}))!.predicted).toEqual({ in_range_now: 91 })
    expect(await db().collection('farms').countDocuments({ updatedAt: { $exists: true } })).toBe(0)
    expect((await db().collection('farms').findOne({ name: 'both' }))!.updated_at).toEqual(newer)
    expect((await db().collection('users').findOne({ email: 'old@test.vn' }))!.phone).toBe('0901234567')
    await expect(migrateDbFormat()).resolves.toEqual({ farms: 0, houses: 0, zones: 0 })
  })
})
