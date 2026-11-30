import express from 'express'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import mongoose from 'mongoose'
import { MongoMemoryServer } from 'mongodb-memory-server'
import authRoutes from '@/routes/auth.route'
import invitationRoutes from '@/routes/invitations.route'
import { errorHandler } from '@/middlewares/errorHandler.middleware'
import { migrateRemoveOtpLogin } from '@/scripts/migrate-remove-otp-login.script'
import { AuditLog } from '@/models/auditLog.model'
import { Farm } from '@/models/farm.model'
import { House } from '@/models/houseZone.model'
import { Invitation } from '@/models/invitation.model'
import { Notification } from '@/models/notification.model'
import { User } from '@/models/user.model'
import { loginUser } from '@/services/auth.service'
import {
  acceptInvitation, createAccountFromInvitation, declineInvitation, expireStaleInvitations, inviteMember, softDeleteFarm,
} from '@/services/farm.service'

process.env.JWT_ACCESS_SECRET = 'test-access-secret'
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret'

const app = express()
app.use(express.json())
app.use('/auth', authRoutes)
app.use('/invitations', invitationRoutes)
app.use(errorHandler)

let mongod: MongoMemoryServer

beforeAll(async () => {
  mongod = await MongoMemoryServer.create()
  await mongoose.connect(mongod.getUri())
})

afterAll(async () => {
  await mongoose.disconnect()
  await mongod.stop()
})

afterEach(async () => {
  await Promise.all([AuditLog.deleteMany({}), Farm.deleteMany({}), Invitation.deleteMany({}), User.deleteMany({}), House.deleteMany({}), Notification.deleteMany({})])
})

async function seed(role: 'FARM_OWNER', email = 'invitee@test.vn') {
  const owner = await User.create({ email: 'owner@test.vn', password_hash: 'password123', full_name: 'Owner', role: 'FARM_OWNER' })
  const farm = await Farm.create({
    name: 'Farm', address: 'HCMC', owner_id: owner._id,
    members: [{ user_id: owner._id, is_primary: true, joined_at: new Date('2026-01-01') }],
  })
  const invitation = await Invitation.create({
    farm_id: farm._id, invited_email: email, invited_role: role, invited_by: owner._id,
    token: `tok-${role}`, expires_at: new Date(Date.now() + 86_400_000),
  })
  return { owner, farm, invitation }
}

describe('createAccountFromInvitation (AUTH-FR-010)', () => {
  const input = { full_name: 'Invitee', password: 'password123' }

  it('creates the account with the e-mail and role of the invitation and adds it to the farm', async () => {
    const { farm, invitation } = await seed('FARM_OWNER')

    const user = await createAccountFromInvitation(invitation.token, input)

    expect(user.email).toBe('invitee@test.vn')
    expect(user.role).toBe('FARM_OWNER')
    expect((await Invitation.findById(invitation._id))!.status).toBe('ACCEPTED')
    const member = (await Farm.findById(farm._id))!.members.find(m => String(m.user_id) === String(user._id))!
    expect(member.role).toBe('FARM_OWNER')
    // Đăng nhập được bằng mật khẩu vừa đặt
    await expect(loginUser({ email: 'invitee@test.vn', password: 'password123' })).resolves.toMatchObject({ user: { role: 'FARM_OWNER' } })
  })

  it('rejects an expired, used or unknown link and an e-mail that already has an account', async () => {
    const { invitation } = await seed('FARM_OWNER')
    await expect(createAccountFromInvitation('no-such-token', input)).rejects.toMatchObject({ statusCode: 404 })

    await User.create({ email: 'invitee@test.vn', password_hash: 'password123', full_name: 'Has', role: 'FARM_OWNER' })
    await expect(createAccountFromInvitation(invitation.token, input)).rejects.toMatchObject({ statusCode: 409 })
    await User.deleteOne({ email: 'invitee@test.vn' })

    await Invitation.updateOne({ _id: invitation._id }, { expires_at: new Date(Date.now() - 1000) })
    await expect(createAccountFromInvitation(invitation.token, input)).rejects.toMatchObject({ statusCode: 409 })
    expect((await Invitation.findById(invitation._id))!.status).toBe('EXPIRED')
    await expect(createAccountFromInvitation(invitation.token, input)).rejects.toMatchObject({ statusCode: 409 })
    expect(await User.exists({ email: 'invitee@test.vn' })).toBeNull()
  })

  it('creates nothing when the farm of the invitation was deleted', async () => {
    const { farm, invitation } = await seed('FARM_OWNER')
    await Farm.updateOne({ _id: farm._id }, { is_deleted: true })

    await expect(createAccountFromInvitation(invitation.token, input)).rejects.toMatchObject({ statusCode: 404 })
    expect(await User.exists({ email: 'invitee@test.vn' })).toBeNull()
    expect((await Invitation.findById(invitation._id))!.status).toBe('PENDING')
  })

  it('POST /invitations/:token/create-account returns 201 without the password hash and validates the body', async () => {
    const { invitation } = await seed('FARM_OWNER')
    await request(app).post(`/invitations/${invitation.token}/create-account`).send({ full_name: 'X', password: 'short' }).expect(422)

    const res = await request(app).post(`/invitations/${invitation.token}/create-account`).send(input).expect(201)
    expect(res.body.data).toMatchObject({ email: 'invitee@test.vn', role: 'FARM_OWNER' })
    expect(res.body.data).not.toHaveProperty('password_hash')
  })
})

describe('no public sign-up and no OTP sign-in (Report 3 §1.2, §8)', () => {
  it.each(['/auth/register', '/auth/otp/send', '/auth/otp/verify'])('%s returns 404', async path => {
    await request(app).post(path).send({ email: 'a@test.vn', password: 'password123', full_name: 'A', otp: '123456' }).expect(404)
    expect(await User.countDocuments()).toBe(0)
  })

  it('migrate:remove-otp-login removes the old OTP fields and is safe to re-run', async () => {
    await mongoose.connection.db!.collection('users').insertOne({ email: 'old@test.vn', otp_code: 'h', otp_expires: new Date() })
    await expect(migrateRemoveOtpLogin()).resolves.toEqual({ usersUpdated: 1 })
    const doc = await mongoose.connection.db!.collection('users').findOne({ email: 'old@test.vn' })
    expect(doc).not.toHaveProperty('otp_code')
    expect(doc).not.toHaveProperty('otp_expires')
    await expect(migrateRemoveOtpLogin()).resolves.toEqual({ usersUpdated: 0 })
  })
})

describe('acceptInvitation', () => {
  it('adds the accepting user to the farm for a FARM_OWNER invitation', async () => {
    const { farm, invitation } = await seed('FARM_OWNER')
    const invitee = await User.create({ email: 'invitee@test.vn', password_hash: 'password123', full_name: 'Invitee', role: 'FARM_OWNER' })

    const result = await acceptInvitation(invitation.token, { _id: String(invitee._id), email: invitee.email, role: 'FARM_OWNER' } as never)

    expect(String(result._id)).toBe(String(farm._id))
    expect(result.members.some(m => String(m.user_id) === String(invitee._id))).toBe(true)
    expect((await Invitation.findById(invitation._id))!.status).toBe('ACCEPTED')
  })

  it('ghi nhật ký FARM_MEMBER_JOINED theo farm, cùng chỗ với lúc mời và lúc gỡ', async () => {
    const { owner, farm, invitation } = await seed('FARM_OWNER')
    const invitee = await User.create({ email: 'invitee@test.vn', password_hash: 'password123', full_name: 'Invitee', role: 'FARM_OWNER' })

    await acceptInvitation(invitation.token, { _id: String(invitee._id), email: invitee.email, role: 'FARM_OWNER' } as never)

    expect(await AuditLog.find({ action: 'FARM_MEMBER_JOINED' }).lean()).toEqual([expect.objectContaining({
      actor_id: invitee._id, target_type: 'farm', target_id: farm._id, farm_id: farm._id,
      metadata: { user_id: String(invitee._id), role: 'FARM_OWNER', invitation_id: String(invitation._id), invited_by: String(owner._id) },
    })])
  })

  it('farm của lời mời không còn: báo lỗi và lời mời vẫn chờ, không bị tiêu mất', async () => {
    const { farm, invitation } = await seed('FARM_OWNER')
    const invitee = await User.create({ email: 'invitee@test.vn', password_hash: 'password123', full_name: 'Invitee', role: 'FARM_OWNER' })
    await Farm.deleteOne({ _id: farm._id })

    await expect(acceptInvitation(invitation.token, { _id: String(invitee._id), email: invitee.email, role: 'FARM_OWNER' } as never))
      .rejects.toMatchObject({ statusCode: 404 })
    expect((await Invitation.findById(invitation._id))!.status).toBe('PENDING')
    expect(await AuditLog.countDocuments({ action: 'FARM_MEMBER_JOINED' })).toBe(0)
  })

  it('tạo tài khoản từ link cũng ghi FARM_MEMBER_JOINED', async () => {
    const { farm, invitation } = await seed('FARM_OWNER')
    const user = await createAccountFromInvitation(invitation.token, { full_name: 'Invitee', password: 'password123' })
    expect(await AuditLog.exists({ action: 'FARM_MEMBER_JOINED', target_id: farm._id, 'metadata.user_id': String(user._id) })).toBeTruthy()
  })
})

describe('inviteMember', () => {
  it('still refuses a second pending FARM_OWNER invitation for the same email', async () => {
    const { owner, farm } = await seed('FARM_OWNER')
    await expect(inviteMember(String(farm._id), { _id: String(owner._id), role: 'FARM_OWNER' } as never, { email: 'invitee@test.vn' }))
      .rejects.toMatchObject({ statusCode: 409 })
  })
})

describe('mời kỹ thuật viên kèm nhà: chấp nhận là được giao nhà ngay (AUTH-FR-013)', () => {
  const asOwner = (owner: { _id: unknown }) => ({ _id: String(owner._id), email: 'owner@test.vn', role: 'FARM_OWNER' }) as never
  const techUser = (tech: { _id: unknown; email: string }) => ({ _id: String(tech._id), email: tech.email, role: 'FARM_TECHNICIAN' }) as never

  async function farmWithHouses() {
    const owner = await User.create({ email: 'owner@test.vn', password_hash: 'password123', full_name: 'Chủ', role: 'FARM_OWNER' })
    const farm = await Farm.create({ name: 'F', address: 'x', owner_id: owner._id, members: [{ user_id: owner._id, is_primary: true }] })
    const [h1, h2] = await House.create([{ farm_id: farm._id, name: 'Nhà 1' }, { farm_id: farm._id, name: 'Nhà 2' }])
    return { owner, farm, h1, h2 }
  }
  const techsOf = async (houseId: unknown) => (await House.findById(houseId).lean())!.technicians.map(t => ({ user_id: String(t.user_id), primary: t.primary }))

  it('kỹ thuật viên đầu tiên của nhà thành người chính, người sau là phụ; nhà không có trong lời mời không bị giao', async () => {
    const { owner, farm, h1, h2 } = await farmWithHouses()
    const [a, b] = await User.create([
      { email: 'a@test.vn', password_hash: 'password123', full_name: 'A', role: 'FARM_TECHNICIAN' },
      { email: 'b@test.vn', password_hash: 'password123', full_name: 'B', role: 'FARM_TECHNICIAN' },
    ])
    const invA = await inviteMember(String(farm._id), asOwner(owner), { email: 'a@test.vn', role: 'FARM_TECHNICIAN', house_ids: [String(h1._id)] })
    const invB = await inviteMember(String(farm._id), asOwner(owner), { email: 'b@test.vn', role: 'FARM_TECHNICIAN', house_ids: [String(h1._id), String(h2._id)] })

    await acceptInvitation(invA.token, techUser(a))
    await acceptInvitation(invB.token, techUser(b))

    expect(await techsOf(h1._id)).toEqual([{ user_id: String(a._id), primary: true }, { user_id: String(b._id), primary: false }])
    expect(await techsOf(h2._id)).toEqual([{ user_id: String(b._id), primary: true }])
    // Nhật ký giao nhà như khi Chủ nhà yến tự giao, ghi theo người mời
    const logs = await AuditLog.find({ action: 'HOUSE_TECHNICIAN_ASSIGNED' }).lean()
    expect(logs).toHaveLength(3)
    expect(logs.every(log => String(log.actor_id) === String(owner._id))).toBe(true)
  })

  it('tạo tài khoản từ link cũng được giao nhà; nhà đã xoá sau lúc mời thì bỏ qua', async () => {
    const { owner, farm, h1, h2 } = await farmWithHouses()
    const inv = await inviteMember(String(farm._id), asOwner(owner), { email: 'new@test.vn', role: 'FARM_TECHNICIAN', house_ids: [String(h1._id), String(h2._id)] })
    await House.updateOne({ _id: h2._id }, { is_deleted: true })

    const tech = await createAccountFromInvitation(inv.token, { full_name: 'Thợ mới', password: 'password123' })

    expect(await techsOf(h1._id)).toEqual([{ user_id: String(tech._id), primary: true }])
    expect((await House.findOne({ _id: h2._id, is_deleted: true }).lean())!.technicians).toEqual([])
  })

  it('từ chối nhà của trang trại khác và giao nhà cho vai trò khác kỹ thuật viên', async () => {
    const { owner, farm, h1 } = await farmWithHouses()
    const otherHouse = await House.create({ farm_id: new mongoose.Types.ObjectId(), name: 'Nhà lạ' })

    await expect(inviteMember(String(farm._id), asOwner(owner), { email: 'x@test.vn', role: 'FARM_TECHNICIAN', house_ids: [String(otherHouse._id)] }))
      .rejects.toMatchObject({ statusCode: 400 })
    await expect(inviteMember(String(farm._id), asOwner(owner), { email: 'y@test.vn', role: 'DOMAIN_EXPERT', house_ids: [String(h1._id)] }))
      .rejects.toMatchObject({ statusCode: 400 })
    expect(await Invitation.countDocuments()).toBe(0)
  })
})

describe('lời mời tới tài khoản đã có: báo trong ứng dụng để bấm vào trả lời (AUTH-FR-010)', () => {
  const ownerUser = (owner: { _id: unknown }) => ({ _id: String(owner._id), email: 'owner@test.vn', role: 'FARM_OWNER' }) as never
  const tokenOf = (user: { _id: unknown; role: string }) => jwt.sign({ sub: String(user._id), role: user.role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' })

  async function invited() {
    const owner = await User.create({ email: 'owner@test.vn', password_hash: 'password123', full_name: 'Chủ A', role: 'FARM_OWNER' })
    const farm = await Farm.create({ name: 'Trại Phước Hậu', address: 'x', owner_id: owner._id, members: [{ user_id: owner._id, is_primary: true }] })
    const tech = await User.create({ email: 'tech@test.vn', password_hash: 'password123', full_name: 'Thợ B', role: 'FARM_TECHNICIAN' })
    const invitation = await inviteMember(String(farm._id), ownerUser(owner), { email: 'Tech@Test.vn', role: 'FARM_TECHNICIAN' })
    return { owner, farm, tech, invitation }
  }

  it('tài khoản đã có nhận một thông báo trỏ tới lời mời; email chưa có tài khoản thì chỉ có thư', async () => {
    const { owner, farm, tech, invitation } = await invited()
    const notices = await Notification.find({ user_id: tech._id }).lean()
    expect(notices).toHaveLength(1)
    expect(notices[0].ref).toMatchObject({ kind: 'invitation' })
    expect(String(notices[0].ref!.id)).toBe(String(invitation._id))
    expect(notices[0].title).toBe('Lời mời tham gia trang trại "Trại Phước Hậu"')
    expect(notices[0].body).toContain('Chủ A mời bạn')

    await inviteMember(String(farm._id), ownerUser(owner), { email: 'new@test.vn', role: 'FARM_TECHNICIAN' })
    expect(await Notification.countDocuments()).toBe(1)
  })

  it('GET /invitations/received trả lời mời đang chờ của chính người đăng nhập, kèm token để mở trang trả lời', async () => {
    const { tech, invitation, owner } = await invited()
    // Lời mời khác: đã hết hạn, và gửi cho email khác
    await Invitation.create({ farm_id: invitation.farm_id, invited_email: 'tech@test.vn', invited_role: 'FARM_TECHNICIAN', invited_by: owner._id, token: 'old', expires_at: new Date(Date.now() - 1000) })

    const res = await request(app).get('/invitations/received').set('Authorization', `Bearer ${tokenOf(tech)}`)
    expect(res.status).toBe(200)
    expect(res.body.data).toEqual([{
      _id: String(invitation._id), token: invitation.token, invited_role: 'FARM_TECHNICIAN',
      expires_at: invitation.expires_at.toISOString(), farm: { _id: String(invitation.farm_id), name: 'Trại Phước Hậu' },
    }])
    expect((await request(app).get('/invitations/received').set('Authorization', `Bearer ${tokenOf(owner)}`)).body.data).toEqual([])
    expect((await request(app).get('/invitations/received')).status).toBe(401)
  })

  it('chấp nhận, từ chối, hết hạn hay xoá trang trại thì thông báo của lời mời mất theo', async () => {
    const accepted = await invited()
    await acceptInvitation(accepted.invitation.token, { _id: String(accepted.tech._id), email: 'tech@test.vn', role: 'FARM_TECHNICIAN' } as never)
    expect(await Notification.countDocuments({ 'ref.kind': 'invitation' })).toBe(0)

    await Promise.all([AuditLog.deleteMany({}), Farm.deleteMany({}), Invitation.deleteMany({}), User.deleteMany({})])
    const declined = await invited()
    await declineInvitation(declined.invitation.token)
    expect(await Notification.countDocuments({ 'ref.kind': 'invitation' })).toBe(0)

    await Promise.all([AuditLog.deleteMany({}), Farm.deleteMany({}), Invitation.deleteMany({}), User.deleteMany({})])
    const expired = await invited()
    await Invitation.updateOne({ _id: expired.invitation._id }, { expires_at: new Date(Date.now() - 1000) })
    expect(await expireStaleInvitations()).toBe(1)
    expect(await Notification.countDocuments({ 'ref.kind': 'invitation' })).toBe(0)

    await Promise.all([AuditLog.deleteMany({}), Farm.deleteMany({}), Invitation.deleteMany({}), User.deleteMany({})])
    const deleted = await invited()
    await softDeleteFarm(deleted.farm, ownerUser(deleted.owner))
    expect(await Notification.countDocuments({ 'ref.kind': 'invitation' })).toBe(0)
  })
})
