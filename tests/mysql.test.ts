import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import mysql from 'mysql2/promise'
import { hash } from 'argon2'
import request from 'supertest'
import pino from 'pino'
import { input } from './fixtures.js'
import { createApp } from '../api/src/app.js'
import { connectDatabase } from '../api/src/database/connection.js'
import { configureManager } from '../api/src/config/manager.js'

const uri = process.env.MYSQL_TEST_URL
if (!uri || !new URL(uri).pathname.endsWith('_test')) throw new Error('Set MYSQL_TEST_URL to a fresh test schema ending in _test.')
const pool = connectDatabase(uri)
const app = createApp(input, undefined, pino({ level: process.env.LOG_LEVEL ?? 'silent' }), configureManager(pool, randomUUID(), input, false))
const password = 'assessment-' + randomUUID()
const first = request.agent(app)
const other = request.agent(app)
let createdId = ''

beforeAll(async () => {
  const migration = await mysql.createConnection({ uri, multipleStatements: true })
  try {
    const [tables] = await migration.query<mysql.RowDataPacket[]>('SHOW TABLES')
    expect(tables).toHaveLength(0)
    await migration.query(await readFile('api/src/database/migrations/001_initial.sql', 'utf8'))
    await migration.query(await readFile('api/src/database/migrations/002_snapshot.sql', 'utf8'))
  } finally {
    await migration.end()
  }
  const passwordHash = await hash(password)
  await pool.execute('INSERT INTO hotel (hotel_id,hotel_uuid,hotel_code,hotel_name,hotel_timezone) VALUES (1,?,?,?,?),(2,?,?,?,?)',
    [randomUUID(), 'lumen-sg', 'Lumen Boutique Hotel', '+08:00', randomUUID(), 'another-hotel', 'Other Hotel', '+08:00'])
  await pool.execute('INSERT INTO hotel_user (user_id,user_uuid,user_hotel_id,user_name,user_email,user_password_hash,user_is_active) VALUES (11,?,1,?,?,?,1),(21,?,2,?,?,?,1),(12,?,1,?,?,?,0)',
    [randomUUID(), 'Manager One', 'manager@example.invalid', passwordHash,
      randomUUID(), 'Manager Two', 'manager@example.invalid', passwordHash,
      randomUUID(), 'Disabled', 'disabled@example.invalid', passwordHash])
})

afterAll(async () => { await pool.end() })

const login = (hotel: string, identifier: string) => ({ hotel, identifier, password })

describe('MySQL persistence and access', () => {
  it('enforces email and UUID uniqueness within the appropriate scope', async () => {
    await expect(pool.execute("INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) VALUES (?,1,'Duplicate','manager@example.invalid','unused')", [randomUUID()]))
      .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    await expect(pool.execute("INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) SELECT user_uuid,2,'Duplicate','other@example.invalid','unused' FROM hotel_user WHERE user_id=11"))
      .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    const [rows] = await pool.query<mysql.RowDataPacket[]>("SELECT count(*) n FROM hotel_user WHERE user_email='manager@example.invalid'")
    expect(Number(rows[0].n)).toBe(2)
  })

  it('rejects incorrect credentials, inactive users and cross-hotel account IDs', async () => {
    await request(app).post('/manager/login').send({ ...login('lumen-sg', '11'), password: 'wrong' }).expect(401)
    await request(app).post('/manager/login').send(login('lumen-sg', '12')).expect(401)
    await request(app).post('/manager/login').send(login('another-hotel', '11')).expect(401)
  })

  it('supports login by ID or normalized email and stores active sessions', async () => {
    const signedIn = await first.post('/manager/login').send(login('lumen-sg', '11')).expect(200)
    expect(signedIn.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/i)
    expect(signedIn.body.manager.name).toBe('Manager One')
    await first.get('/manager/session').expect(200, { manager: { name: 'Manager One' } })
    await other.post('/manager/login').send(login('another-hotel', ' Manager@Example.Invalid ')).expect(200)
    const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT session_hotel_id,session_user_id FROM hotel_session')
    expect(rows.map(row => String(row.session_user_id)).sort()).toEqual(['11', '21'])
  })

  it('saves and reloads the exact original evidence, including Unicode, using the authenticated author', async () => {
    const response = await first.post('/manager/reports').send({ morningDate: '2026-05-30', userId: '21' }).expect(201)
    createdId = response.body.id
    const [rows] = await pool.execute<mysql.RowDataPacket[]>('SELECT handover_user_id, handover_cutoff_datetime FROM handover WHERE handover_uuid=?', [createdId])
    expect(String(rows[0].handover_user_id)).toBe('11')
    expect(rows[0].handover_cutoff_datetime).toMatch(/^2026-05-29 23:00:00/)
    const saved = await first.get('/manager/reports/' + createdId).expect(200)
    const fresh = await request(app).post('/handover').send(input).expect(200)
    expect(saved.body).toEqual(fresh.body)
    await first.get('/manager/reports').expect(200, [{ id: createdId, morningDate: '2026-05-30' }])
  })

  it('rejects cross-hotel reads, saves, and database references', async () => {
    await other.get('/manager/reports/' + createdId).expect(404)
    await other.get('/manager/reports').expect(200, [])
    await other.post('/manager/reports').send({ morningDate: '2026-05-30' }).expect(409)
    await expect(pool.execute("INSERT INTO hotel_session (session_key_hash,session_hotel_id,session_user_id,session_expires_datetime,session_data) VALUES (REPEAT('a',64),2,11,UTC_TIMESTAMP(),JSON_OBJECT())"))
      .rejects.toMatchObject({ code: 'ER_NO_REFERENCED_ROW_2' })
  })

  it('rolls back a report when a detail insert fails', async () => {
    const count = async () => Number((await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) n FROM handover'))[0][0].n)
    const before = await count()
    await pool.query("CREATE TRIGGER test_fail_detail BEFORE INSERT ON handover_detail FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test detail failure'")
    try {
      await first.post('/manager/reports').send({ morningDate: '2026-05-29' }).expect(500)
    } finally {
      await pool.query('DROP TRIGGER test_fail_detail')
    }
    expect(await count()).toBe(before)
  })

  it('revokes the session at logout and keeps public generation independent', async () => {
    await first.post('/manager/logout').send({}).expect(200)
    await first.get('/manager/reports/' + createdId).expect(401)
    await request(app).post('/handover').send(input).expect(200)
    await request(app).get('/manager/reports').expect(401)
  })
})
