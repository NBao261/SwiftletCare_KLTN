import express, { type RequestHandler } from 'express'
import request from 'supertest'

// Limiter đọc env lúc nạp module: đặt giới hạn nhỏ TRƯỚC khi require
process.env.JWT_ACCESS_SECRET = 'test-access-secret'
process.env.AUTH_RATE_LIMIT_MAX = '2'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const limiters = require('@/middlewares/rateLimiter.middleware') as Record<'loginLimiter' | 'passwordResetLimiter', RequestHandler>
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { default: realApp } = require('@/config/app.config') as { default: express.Express }

const ok: RequestHandler = (_req, res) => { res.json({ success: true }) }

const app = express()
app.use(express.json())
app.post('/auth/login', limiters.loginLimiter, (req, res) => {
  res.status(req.body.password === 'right' ? 200 : 401).json({ success: req.body.password === 'right' })
})
app.post('/auth/forgot-password', limiters.passwordResetLimiter, ok)

describe('API đã đăng nhập không bị giới hạn tần suất', () => {
  it('nhiều request liền nhau không bao giờ nhận 429', async () => {
    const statuses = new Set<number>()
    for (let i = 0; i < 350; i++) statuses.add((await request(realApp).get('/khong-co-trang-nay')).status)
    expect([...statuses]).toEqual([404])
  })
})

describe('đăng nhập / OTP — đếm theo IP', () => {
  it('counts only failed logins', async () => {
    for (let i = 0; i < 3; i++) await request(app).post('/auth/login').send({ password: 'right' }).expect(200)

    await request(app).post('/auth/login').send({ password: 'wrong' }).expect(401)
    await request(app).post('/auth/login').send({ password: 'wrong' }).expect(401)
    const blocked = await request(app).post('/auth/login').send({ password: 'right' }).expect(429)
    expect(blocked.body.error.code).toBe('RATE_LIMITED')
  })

  it('counts every password-reset e-mail, successful or not', async () => {
    await request(app).post('/auth/forgot-password').expect(200)
    await request(app).post('/auth/forgot-password').expect(200)
    await request(app).post('/auth/forgot-password').expect(429)
  })
})
