import session, { type SessionData } from 'express-session'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import type { Identity } from '../models/manager.js'
import { digest, utcSql } from '../database/connection.js'

declare module 'express-session' {
  interface SessionData { identity?: Identity }
}

export const lifetime = 8 * 60 * 60 * 1000
export const cookieName = 'vouch.sid'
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

export function hotelSession(pool: Pool, secret: string, secure: boolean) {
  if (secret.length < 32) throw new Error('SESSION_SECRET requires at least 32 characters')
  return session({
    name: cookieName,
    secret,
    store: new HotelSessionStore(pool),
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure, maxAge: lifetime },
  })
}
