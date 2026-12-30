import { Router, type NextFunction, type Request, type Response } from 'express'
import session, { type SessionData } from 'express-session'
import { rateLimit } from 'express-rate-limit'
import { hash, verify } from 'argon2'
import { type Pool, type RowDataPacket } from 'mysql2/promise'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import { digest, listReports, loadReport, saveReport, utcSql, type Identity } from './database.js'
import { morningSchema, type HandoverRequest } from './contract.js'

declare module 'express-session' {
  interface SessionData { identity?: Identity }
}

const lifetime = 8 * 60 * 60 * 1000
const cookieName = 'vouch.sid'
type SaveCallback = (error?: unknown) => void
type GetCallback = (error: unknown, value?: SessionData | null) => void

class HotelSessionStore extends session.Store {
  constructor(private pool: Pool) { super() }

  get(sid: string, next: GetCallback) {
    this.pool.execute<(RowDataPacket & { data: SessionData })[]>(
      'SELECT s.session_data data FROM hotel_session s JOIN hotel_user u ON u.user_id=s.session_user_id AND u.user_hotel_id=s.session_hotel_id WHERE s.session_key_hash=? AND s.session_expires_datetime > UTC_TIMESTAMP(3) AND u.user_is_active=1',
      [digest(sid)],
    ).then(([rows]) => next(null, rows[0]?.data ?? null), next)
  }

  set(sid: string, data: SessionData, next?: SaveCallback) {
    if (!data.identity) return next?.()
    const { hotelId, userId } = data.identity
    const expiry = data.cookie.expires ?? new Date(Date.now() + lifetime)
    this.pool.execute(
      'INSERT INTO hotel_session (session_key_hash,session_hotel_id,session_user_id,session_data,session_expires_datetime) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE session_data=?,session_expires_datetime=?',
      [digest(sid), hotelId, userId, JSON.stringify(data), utcSql(new Date(expiry).toISOString()), JSON.stringify(data), utcSql(new Date(expiry).toISOString())],
    ).then(() => next?.(), next)
  }

  destroy(sid: string, next?: SaveCallback) {
    this.pool.execute('DELETE FROM hotel_session WHERE session_key_hash=?', [digest(sid)]).then(() => next?.(), next)
  }
}

interface LoginRow extends RowDataPacket, Identity { passwordHash: string; active: number }
const loginInput = z.object({
  hotel: z.string().trim().min(1).max(100),
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(512),
})
const jsonOnly = (req: Request, res: Response, next: NextFunction) => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Send a JSON request.' })
    return
  }
  next()
}

export function managerRoutes(
  pool: Pool, secret: string, fixture: Omit<HandoverRequest, 'morningDate'>, secure: boolean,
) {
  if (secret.length < 32) throw new Error('SESSION_SECRET requires at least 32 characters')
  const router = Router()
  const dummyPassword = hash(randomUUID())
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  router.use(session({
    name: cookieName, secret, store: new HotelSessionStore(pool),
    resave: false, saveUninitialized: false, rolling: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure, maxAge: lifetime },
  }))

  router.get('/session', (req, res) => res.json({ manager: req.session.identity && { name: req.session.identity.name } }))
  router.post('/login', jsonOnly, rateLimit({
    windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again later.' },
  }), async (req, res) => {
    const parsed = loginInput.safeParse(req.body)
    const data = parsed.success ? parsed.data : undefined
    if (!data) {
      res.status(400).json({ error: 'Enter your hotel code, user ID or email, and password.' })
      return
    }
    const numeric = /^[1-9]\d{0,19}$/.test(data.identifier)
    const [rows] = await pool.execute<LoginRow[]>(
      'SELECT u.user_id userId,h.hotel_id hotelId,h.hotel_code hotelCode,u.user_name name,u.user_password_hash passwordHash,u.user_is_active active FROM hotel_user u JOIN hotel h ON u.user_hotel_id=h.hotel_id WHERE h.hotel_code=? AND ' + (numeric ? 'u.user_id=CAST(? AS UNSIGNED)' : 'u.user_email=?') + ' LIMIT 1',
      [data.hotel, data.identifier.toLowerCase()],
    )
    const user = rows[0]
    const allowed = await verify(user?.passwordHash ?? await dummyPassword, data.password).catch(() => false)
    if (!allowed || !user || user.active !== 1) {
      res.status(401).json({ error: 'Could not sign in with those details.' })
      return
    }
    await promisify(req.session.regenerate).call(req.session)
    const { userId, hotelId, hotelCode, name } = user
    req.session.identity = { userId, hotelId, hotelCode, name }
    await pool.execute('UPDATE hotel_user SET user_last_login_datetime=UTC_TIMESTAMP(3) WHERE user_hotel_id=? AND user_id=?', [hotelId, userId])
    await promisify(req.session.save).call(req.session)
    res.json({ manager: { name } })
  })

  router.post('/logout', jsonOnly, async (req, res) => {
    await promisify(req.session.destroy).call(req.session)
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', secure })
    res.json({ ok: true })
  })

  router.use('/reports', (req, res, next) => {
    if (!req.session.identity) {
      res.status(401).json({ error: 'Sign in to access saved reports.' })
      return
    }
    next()
  })
  router.get('/reports', async (req, res) => res.json(await listReports(pool, req.session.identity!)))
  router.post('/reports', jsonOnly, async (req, res) => {
    const account = req.session.identity!
    if (account.hotelCode !== fixture.hotel.id) {
      res.status(409).json({ error: 'The demo feed belongs to another hotel.' })
      return
    }
    const date = morningSchema.safeParse(req.body?.morningDate)
    if (!date.success) {
      res.status(400).json({ error: 'Choose a valid morning.' })
      return
    }
    res.status(201).json(await saveReport(pool, account, { ...fixture, morningDate: date.data }))
  })
  router.get('/reports/:id', async (req, res) => {
    const id = z.uuid().safeParse(req.params.id)
    const report = id.success ? await loadReport(pool, req.session.identity!, id.data) : undefined
    if (!report) {
      res.status(404).json({ error: 'Saved report not found.' })
      return
    }
    res.json(report)
  })
  return router
}
