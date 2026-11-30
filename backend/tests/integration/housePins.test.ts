import express from 'express'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import request from 'supertest'
import farmRoutes from '@/routes/farms.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { House } from '@/models/houseZone.model'
import { User } from '@/models/user.model'
import type { Role } from '@/types'
import { seedOwnerFarm, useTestDb } from '../helpers/ownerFarm'

process.env.JWT_ACCESS_SECRET = 'test-access-secret'

const app = express()
app.use(express.json())
app.use('/farms', farmRoutes)
app.use(errorHandler)

useTestDb()

let seq = 0
async function account(role: Role) {
  seq++
  const user = await User.create({ email: `pin${seq}@test.vn`, password_hash: 'password123', full_name: role, role })
  return { user, token: jwt.sign({ sub: String(user._id), role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' }) }
}

const as = (token: string) => ({
  get: (path: string) => request(app).get(path).set('Authorization', `Bearer ${token}`),
  put: (path: string, body: object = {}) => request(app).put(path).set('Authorization', `Bearer ${token}`).send(body),
  delete: (path: string) => request(app).delete(path).set('Authorization', `Bearer ${token}`),
})
const pin = (houseId: unknown) => `/farms/houses/${houseId}/pin`

// Farm có 3 nhà, 1 chuyên gia, 1 thợ được giao nhà 1
async function seed() {
  const ctx = await seedOwnerFarm()
  const h1 = (await House.findOne({ farm_id: ctx.farm._id }))!
  const [h2, h3] = await House.create([{ farm_id: ctx.farm._id, name: 'H2' }, { farm_id: ctx.farm._id, name: 'H3' }])
  const expert = await account('DOMAIN_EXPERT')
  const tech = await account('FARM_TECHNICIAN')
  ctx.farm.members.push({ user_id: expert.user._id, role: 'DOMAIN_EXPERT' } as never, { user_id: tech.user._id, role: 'FARM_TECHNICIAN' } as never)
  await ctx.farm.save()
  const owner = as(ctx.token)
  await owner.put(`/farms/houses/${h1._id}/technicians/${tech.user._id}`, { primary: true }).expect(200)
  return { ...ctx, owner, h1, h2, h3, expert, tech }
}

describe('ghim nhà yến theo tài khoản', () => {
  it('chủ ghim, ghim lại không trùng, bỏ ghim; danh sách giữ thứ tự ghim', async () => {
    const { owner, h1, h2, h3 } = await seed()
    expect((await owner.get('/farms/houses/pinned').expect(200)).body.data).toEqual({ house_ids: [] })

    await owner.put(pin(h3._id)).expect(200)
    const res = await owner.put(pin(h1._id)).expect(200)
    expect(res.body.data.house_ids).toEqual([String(h3._id), String(h1._id)])

    // Ghim lại nhà đã ghim: không lỗi, không trùng
    expect((await owner.put(pin(h3._id)).expect(200)).body.data.house_ids).toEqual([String(h3._id), String(h1._id)])

    expect((await owner.delete(pin(h3._id)).expect(200)).body.data.house_ids).toEqual([String(h1._id)])
    // Bỏ nhà chưa ghim: không lỗi
    expect((await owner.delete(pin(h2._id)).expect(200)).body.data.house_ids).toEqual([String(h1._id)])
    expect((await owner.get('/farms/houses/pinned').expect(200)).body.data.house_ids).toEqual([String(h1._id)])
  })

  it('mỗi tài khoản một danh sách riêng; chuyên gia ghim được mọi nhà của farm', async () => {
    const { owner, expert, h1, h2 } = await seed()
    await owner.put(pin(h1._id)).expect(200)
    const asExpert = as(expert.token)
    await asExpert.put(pin(h2._id)).expect(200)
    expect((await asExpert.get('/farms/houses/pinned')).body.data.house_ids).toEqual([String(h2._id)])
    expect((await owner.get('/farms/houses/pinned')).body.data.house_ids).toEqual([String(h1._id)])
  })

  it('thợ chỉ ghim nhà được giao; bị gỡ khỏi nhà thì nhà biến khỏi danh sách nhưng vẫn bỏ ghim được', async () => {
    const { owner, tech, h1, h2 } = await seed()
    const asTech = as(tech.token)
    await asTech.put(pin(h2._id)).expect(403)
    await asTech.put(pin(h1._id)).expect(200)

    await owner.delete(`/farms/houses/${h1._id}/technicians/${tech.user._id}`).expect(200)
    expect((await asTech.get('/farms/houses/pinned').expect(200)).body.data.house_ids).toEqual([])
    await asTech.delete(pin(h1._id)).expect(200)
    expect((await User.findById(tech.user._id).lean())!.pinned_house_ids).toHaveLength(0)
  })

  it('nhà bị xoá tự biến khỏi danh sách', async () => {
    const { owner, h1, h2 } = await seed()
    await owner.put(pin(h1._id)).expect(200)
    await owner.put(pin(h2._id)).expect(200)
    await House.updateOne({ _id: h2._id }, { is_deleted: true })
    expect((await owner.get('/farms/houses/pinned')).body.data.house_ids).toEqual([String(h1._id)])
  })

  it('bad case: id sai định dạng 422, nhà không có 404, nhà farm khác 403, Administrator 403, chưa đăng nhập 401', async () => {
    const { owner, h1 } = await seed()
    const other = await seedOwnerFarm()
    const otherHouse = (await House.findOne({ farm_id: other.farm._id }))!

    await owner.put('/farms/houses/not-an-id/pin').expect(422)
    await owner.delete('/farms/houses/not-an-id/pin').expect(422)
    await owner.put(pin(new mongoose.Types.ObjectId())).expect(404)
    await owner.put(pin(otherHouse._id)).expect(403)

    const admin = as((await account('ADMIN')).token)
    await admin.get('/farms/houses/pinned').expect(403)
    await admin.put(pin(h1._id)).expect(403)
    await admin.delete(pin(h1._id)).expect(403)

    await request(app).get('/farms/houses/pinned').expect(401)
    await request(app).put(pin(h1._id)).expect(401)
    expect((await owner.get('/farms/houses/pinned')).body.data.house_ids).toEqual([])
  })

  it('thông tin tài khoản không lộ danh sách thô', async () => {
    const { owner, h1, user } = await seed()
    await owner.put(pin(h1._id)).expect(200)
    const json = (await User.findById(user._id))!.toJSON()
    expect(json).not.toHaveProperty('pinned_house_ids')
  })
})
