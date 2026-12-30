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
const laterShifts = ['2026-05-31', '2026-06-01'].map(day => ({
  id: 'test-shift-' + day, timestamp: day + 'T01:00:00+08:00', type: 'check_in', status: 'resolved',
  description: 'Late arrival, smooth.',
}))
const feed = { ...input, events: [...input.events] }
const app = createApp(feed, undefined, pino({ level: process.env.LOG_LEVEL ?? 'silent' }), configureManager(pool, randomUUID(), feed, false))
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
    await migration.query(await readFile('api/src/database/migrations/003_issue_action.sql', 'utf8'))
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

const login = { email: 'manager@example.invalid', password }

describe('MySQL persistence and access', () => {
  it('enforces email and UUID uniqueness within the appropriate scope', async () => {
    await expect(pool.execute("INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) VALUES (?,1,'Duplicate','manager@example.invalid','unused')", [randomUUID()]))
      .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    await expect(pool.execute("INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) SELECT user_uuid,2,'Duplicate','other@example.invalid','unused' FROM hotel_user WHERE user_id=11"))
      .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' })
    const [rows] = await pool.query<mysql.RowDataPacket[]>("SELECT count(*) n FROM hotel_user WHERE user_email='manager@example.invalid'")
    expect(Number(rows[0].n)).toBe(2)
  })

  it('requires an email and rejects numeric IDs and the old identifier field', async () => {
    await request(app).post('/manager/login').send({ email: '11', password }).expect(400)
    await request(app).post('/manager/login').send({ hotel: 'lumen-sg', identifier: '11', password }).expect(400)
    await request(app).post('/manager/login').send({ email: 'manager@', password }).expect(400)
  })

  it('rejects incorrect passwords, inactive users and unknown hotels', async () => {
    await request(app).post('/manager/login').send({ ...login, password: 'wrong' }).expect(401)
    await request(app).post('/manager/login').send({ email: 'disabled@example.invalid', password }).expect(401)
    await request(app).post('/manager/login').send({ ...login, hotel: 'unknown-hotel' }).expect(401)
  })

  it('scopes normalized email to the default or specified hotel and stores distinct sessions', async () => {
    const signedIn = await first.post('/manager/login').send({ email: ' Manager@Example.Invalid ', password }).expect(200)
    expect(signedIn.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/i)
    expect(signedIn.body.manager.name).toBe('Manager One')
    await first.get('/manager/session').expect(200, { manager: { name: 'Manager One' } })
    await other.post('/manager/login').send({ ...login, hotel: 'another-hotel' }).expect(200, { manager: { name: 'Manager Two' } })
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
    await first.post('/manager/reports').send({ morningDate: '2026-05-30' }).expect(201, response.body)
    await first.get('/manager/reports').expect(200, [{ id: createdId, morningDate: '2026-05-30' }])
  })

  it('rejects cross-hotel reads, saves, and database references', async () => {
    await other.get('/manager/reports/' + createdId).expect(404)
    await other.get('/manager/reports').expect(200, [])
    await other.post('/manager/reports').send({ morningDate: '2026-05-30' }).expect(409)
    await expect(pool.execute("INSERT INTO hotel_session (session_key_hash,session_hotel_id,session_user_id,session_expires_datetime,session_data) VALUES (REPEAT('a',64),2,11,UTC_TIMESTAMP(),JSON_OBJECT())"))
      .rejects.toMatchObject({ code: 'ER_NO_REFERENCED_ROW_2' })
  })

  it('only offers single-click sign-in for the configured reviewer and never returns the password', async () => {
    await request(app).post('/manager/login').send({ reviewer: true }).expect(401)
    await pool.execute('INSERT INTO hotel_user (user_uuid,user_hotel_id,user_name,user_email,user_password_hash) VALUES (?,1,?,?,?)',
      [randomUUID(), 'Vouch Reviewer', 'reviewer@vouch.test', await hash(password)])
    const preview = createApp(input, undefined, pino({ level: 'silent' }), configureManager(pool, randomUUID(), input, false, password))
    const client = request.agent(preview)
    await client.get('/manager/session').expect(200, { reviewerEmail: 'reviewer@vouch.test' })
    await client.post('/manager/login').send({ reviewer: true, email: login.email }).expect(400)
    await client.post('/manager/login').send({ reviewer: true }).expect(200, { manager: { name: 'Vouch Reviewer' } })
    await client.post('/manager/logout').send({}).expect(200)
  })

  const actions = '/manager/actions'
  const update = { morningDate: input.morningDate, sourceRef: 'evt_0018', status: 'acknowledged', previousId: null }
  const progress = (date: string) => first.get(actions).query({ morningDate: date }).expect(200)

  it('rejects a morning that only has carry-overs, with no new shift log', async () => {
    const morningDate = '2026-05-31'
    await first.get(actions).query({ morningDate }).expect(404)
    await first.post(actions).send({ ...update, morningDate }).expect(404)
    await first.post('/manager/reports').send({ morningDate }).expect(409)
  })

  it('limits updates to authenticated managers and actual items at the selected hotel and cutoff', async () => {
    await request(app).get(actions).query({ morningDate: input.morningDate }).expect(401)
    await request(app).post(actions).send(update).expect(401)
    await other.get(actions).query({ morningDate: input.morningDate }).expect(404)
    await other.post(actions).send(update).expect(404)
    await first.post(actions).send({ ...update, sourceRef: 'missing' }).expect(404)
    await first.post(actions).send({ ...update, status: 'closed' }).expect(400)
    await first.post(actions).send({ ...update, status: 'resolved', note: '  ' }).expect(400)
    await first.post(actions).send({ ...update, status: 'reopened', note: 'Still broken' }).expect(409)
    await first.post(actions).send({ ...update, sourceRef: 'evt_0013' }).expect(409)
  })

  it('locks previous handovers, including resolution history, on the server', async () => {
    const morningDate = '2026-05-29'
    const before = await progress(morningDate)
    for (const status of ['acknowledged', 'in_progress', 'resolved', 'reopened']) {
      const sourceRef = status === 'reopened' ? 'evt_0013' : 'evt_0009'
      await first.post(actions).send({ ...update, morningDate, sourceRef, status, note: 'Attempt to backdate' })
        .expect(409).expect(/read-only/)
    }
    await first.post('/manager/reports').send({ morningDate }).expect(409)
    expect((await progress(morningDate)).body).toEqual(before.body)
  })

  it('carries active work over with new evidence but respects a confirmed closure', async () => {
    const prior = { ...input, events: input.events.filter(event => event.timestamp < '2026-05-28'), proseText: '' }
    const priorApp = createApp(prior, undefined, pino({ level: 'silent' }), configureManager(pool, randomUUID(), prior, false))
    const desk = request.agent(priorApp)
    await desk.post('/manager/login').send(login).expect(200)
    const earlier = { ...update, morningDate: '2026-05-27', status: 'in_progress' }
    for (const sourceRef of ['evt_0009', 'evt_0008']) {
      await desk.post(actions).send({ ...earlier, sourceRef }).expect(201)
    }
    await desk.post(actions).send({ ...earlier, sourceRef: 'evt_0007', status: 'resolved', note: 'Checked on site' }).expect(201)
    const before = await progress('2026-05-29')
    const resumed = Object.values(before.body as import('../shared/actions.js').FollowUps)
      .find(entry => entry.history[0]?.sourceRef === 'evt_0007')
    expect(resumed?.status).toBe('open')
    expect(before.body.evt_0013).toMatchObject({ status: 'resolved', sourceResolvedOn: '2026-05-29' })
    expect(before.body.evt_0009.status).toBe('in_progress')
    const today = await progress(input.morningDate)
    // No manager touched this issue. It still carries forward, with no synthetic action.
    expect(before.body.evt_0012).toMatchObject({ status: 'open', history: [] })
    expect(today.body.evt_0012).toEqual(before.body.evt_0012)
    const current = today.body.evt_0019
    expect(current.status).toBe('in_progress')
    expect(current.history[0].sourceRef).toBe('evt_0009')
    await desk.post('/manager/logout').send({}).expect(200)
  })

  it('records an attributed resolution once, carries it forward, and preserves the original snapshot', async () => {
    const ack = await first.post(actions).send({ ...update, userId: '21', author: 'Wrong' }).expect(201)
    const [last] = ack.body.history
    expect(last.author).toBe('Manager One')
    expect(last.createdAt).toMatch(/Z$/)
    const start = await first.post(actions).send({ ...update, status: 'in_progress', previousId: last.id }).expect(201)
    const fix = { ...update, previousId: start.body.history[0].id, status: 'resolved', note: '  AC tested ✓  ' }
    const responses = await Promise.all([first.post(actions).send(fix), first.post(actions).send(fix)])
    expect(responses.map(r => r.status).sort()).toEqual([201, 409])
    feed.events.push(laterShifts[0])
    const next = (await progress('2026-05-31')).body.evt_0018
    expect(next.status).toBe('resolved')
    expect(next.history[0]).toMatchObject({ note: 'AC tested ✓', morningDate: '2026-05-30' })
    expect(next.history.map((a: { status: string }) => a.status)).toEqual(['resolved', 'in_progress', 'acknowledged'])
    const fresh = await request(app).post('/handover').send(input).expect(200)
    await first.get('/manager/reports/' + createdId).expect(200, fresh.body)
    expect(JSON.stringify(fresh.body)).not.toContain('AC tested')
    expect((await progress('2026-05-29')).body.evt_0018).toBeUndefined()
  })

  it('retains the earlier resolution when another manager reopens the issue on a later morning', async () => {
    const date = '2026-05-31'
    const [last] = (await progress(date)).body.evt_0018.history
    const reopen = { ...update, morningDate: date, status: 'reopened', previousId: last.id }
    const reviewer = request.agent(app)
    await reviewer.post('/manager/login').send({ email: 'reviewer@vouch.test', password }).expect(200)
    await reviewer.post(actions).send(reopen).expect(400)
    const response = await reviewer.post(actions).send({ ...reopen, note: 'Stopped cooling again' }).expect(201)
    expect(response.body.history[0]).toMatchObject({ author: 'Vouch Reviewer', status: 'reopened' })
    expect(response.body.history[1]).toEqual(last)
    expect((await progress(input.morningDate)).body.evt_0018.status).toBe('resolved')
    await first.post(actions).send({ ...reopen, morningDate: input.morningDate, note: 'Attempt to edit yesterday' }).expect(409)
    expect((await progress(input.morningDate)).body.evt_0018.history).toHaveLength(3)
  })

  it('can reopen an archived front desk entry even after it drops out of the public feed', async () => {
    const day = '2026-05-31'
    const archived = (await progress(day)).body.evt_0020
    expect(archived.status).toBe('resolved')
    expect(archived.sourceResolvedOn).toBe('2026-05-30')
    expect(archived.archived.sources.evt_0020.text).toContain('Late arrival')
    await first.post(actions).send({
      ...update, morningDate: day, sourceRef: 'evt_0020', status: 'reopened', note: 'Check deposit receipt',
    }).expect(201)
    feed.events.push(laterShifts[1])
    const current = await progress('2026-06-01')
    expect(current.body.evt_0020).toMatchObject({ status: 'reopened', activeTitle: 'Front desk update' })
    expect(current.body.evt_0018.status).toBe('reopened')
    const fresh = await request(app).post('/handover').send({ ...input, morningDate: day }).expect(200)
    expect(fresh.body.sources.evt_0020).toBeUndefined()
  })

  it('rolls back a report when a detail insert fails', async () => {
    const count = async () => Number((await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) n FROM handover'))[0][0].n)
    const before = await count()
    await pool.query("CREATE TRIGGER test_fail_detail BEFORE INSERT ON handover_detail FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test detail failure'")
    try {
      await first.post('/manager/reports').send({ morningDate: '2026-06-01' }).expect(500)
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
