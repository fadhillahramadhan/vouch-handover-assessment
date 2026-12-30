import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { env, argv } from 'node:process'
import { URL } from 'node:url'
import console from 'node:console'
import mysql from 'mysql2/promise'
import { hash } from 'argon2'
import { z } from 'zod'

const url = env.MYSQL_URL
if (!url || new URL(url).pathname.length < 2) throw new Error('Configure MYSQL_URL with a database name')
const db = await mysql.createConnection({ uri: url, multipleStatements: true })
const mode = argv[2]
let locked = false
try {
  if (mode === 'migrate') {
    const [[lock]] = await db.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':handover:migrate'), 10) acquired")
    locked = lock.acquired === 1
    if (!locked) throw new Error('Could not acquire the migration lock')
    await db.query('CREATE TABLE IF NOT EXISTS schema_migration (version SMALLINT NOT NULL PRIMARY KEY)')
    for (const [version, file] of [
      [1, 'api/src/database/migrations/001_initial.sql'],
      [2, 'api/src/database/migrations/002_snapshot.sql'],
      [3, 'api/src/database/migrations/003_issue_action.sql'],
    ]) {
      const [applied] = await db.execute('SELECT version FROM schema_migration WHERE version=?', [version])
      if (applied.length) continue
      await db.query(await readFile(file, 'utf8'))
      await db.execute('INSERT INTO schema_migration VALUES (?)', [version])
      console.log('Applied migration', version)
    }
  } else if (mode === 'seed') {
    const email = env.MANAGER_EMAIL?.trim().toLowerCase()
    const password = env.MANAGER_PASSWORD
    if (!z.email().max(254).safeParse(email).success || !password || password.length < 12 || password.length > 512) {
      throw new Error('Provide a valid MANAGER_EMAIL and a password of 12 to 512 characters')
    }
    const fixture = JSON.parse(await readFile('data/events.json', 'utf8'))
    await db.beginTransaction()
    try {
      const { id, name, timezone } = fixture.hotel
      await db.execute('INSERT INTO hotel (hotel_uuid,hotel_code,hotel_name,hotel_timezone) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE hotel_id=hotel_id', [randomUUID(), id, name, timezone])
      const [[hotel]] = await db.execute('SELECT hotel_id FROM hotel WHERE hotel_code=?', [id])
      await db.execute('INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) VALUES (?,?,?,?,?)', [randomUUID(), hotel.hotel_id, env.MANAGER_NAME?.trim() || 'Demo Manager', email, await hash(password)])
      await db.commit()
      console.log('Created Lumen manager. Sign in with the supplied email.')
    } catch (error) {
      await db.rollback()
      throw error
    }
  } else {
    throw new Error('Use migrate or seed')
  }
} finally {
  if (locked) await db.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':handover:migrate'))")
  await db.end()
}
