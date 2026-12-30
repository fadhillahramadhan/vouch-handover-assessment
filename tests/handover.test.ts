import { describe, it, expect } from 'vitest'
import request from 'supertest'
import pino from 'pino'
import { DateTime } from 'luxon'
import { availableMornings } from '../api/src/services/handover/mornings.js'
import { input } from './fixtures.js'
import { createApp } from '../api/src/app.js'
import { generateHandover } from '../api/src/services/handover/reconcile.js'
import { requestSchema } from '../api/src/controllers/handover-validation.js'

const log = pino({ level: 'silent' })
const app = createApp(input, undefined, log)

describe('handover API', () => {
  it('only offers mornings with their own logs after 07:00 in the hotel timezone, including prose-only shifts', async () => {
    const prior = ['2026-05-26', '2026-05-27', '2026-05-28', '2026-05-29']
    const all = [...prior, '2026-05-30']
    expect(availableMornings(input, DateTime.fromISO('2026-05-30T06:59:59+08:00'))).toEqual(prior)
    expect(availableMornings(input, DateTime.fromISO('2026-05-30T07:00:00+08:00'))).toEqual(all)
    expect(availableMornings(input, DateTime.fromISO('2026-12-30T07:00:00+08:00'))).toEqual(all)
    const demo = await request(app).get('/demo-input').expect(200)
    expect(demo.body.mornings).toEqual(all)
  })

  it('reconciles the corridor leak and keeps the scheduled aircon repair open', async () => {
    const before = await request(app).post('/handover').send({ ...input, morningDate: '2026-05-29' }).expect(200)
    const after = await request(app).post('/handover').send(input).expect(200)
    expect(before.body.items.find((item: { refs: string[] }) => item.refs.includes('evt_0013')).state).toBe('newly_resolved')
    expect(after.body.items.find((item: { refs: string[] }) => item.refs.includes('evt_0013')).state).toBe('resolved_earlier')
    expect(before.body.sources).not.toHaveProperty('evt_0018')
    expect(after.body.items.find((item: { refs: string[] }) => item.refs.includes('evt_0018')).state).toBe('still_open')
  })

  it('reopens a disputed no-show with the original Chinese note attached', () => {
    const report = generateHandover(input)
    const item = report.items.find(item => item.refs.includes('evt_0012'))!
    expect(item.state).toBe('still_open')
    expect(item.refs).toContain('evt_0010')
    expect(item.refs.map(ref => report.sources[ref].text).join('\n')).toContain('我已经按 booking terms')
    expect(report.warnings.join('\n')).toContain('Cancellation is unverified')
  })

  it('keeps the scanner backlog open and the missing deposit separate from a waived deposit', () => {
    const report = generateHandover(input)
    const passports = report.items.find(item => item.refs.includes('evt_0019'))!
    const missing = report.items.find(item => item.refs.includes('evt_0014'))!
    const waived = report.items.find(item => item.refs.includes('evt_0025'))!
    expect(passports).toMatchObject({ state: 'still_open', priority: 'act' })
    expect(passports.refs).toContain('evt_0003')
    expect(missing.refs).toContain('evt_0007')
    expect(missing.refs).not.toContain('evt_0025')
    expect(waived.priority).toBe('fyi')
    expect(report.warnings.join(' ')).toContain('Checkout date is ambiguous')
  })

  it('pairs the uncertain room 205 observation with the original stay and surfaces the passport safe report', () => {
    const report = generateHandover(input)
    const occupancy = report.items.find(item => item.text === 'Verify occupancy before billing')
    expect(occupancy?.room).toBe('205')
    expect(occupancy?.refs).toContain('evt_0024')
    expect(occupancy?.refs.some(ref => report.sources[ref].text.includes('door ajar'))).toBe(true)
    const safe = report.items.find(item => item.room === '208')
    expect(safe?.text).toContain('passport')
    expect(safe?.priority).toBe('act')
  })

  it('retains exact evidence and cannot promote a fee or injected credit to approved', () => {
    const report = generateHandover(input)
    expect(report).toEqual(generateHandover(input))
    const schedule = new Map(input.events.map(event => [event.id, event.description]))
    for (const item of report.items) {
      expect(item.refs).not.toHaveLength(0)
      for (const ref of item.refs) {
        const source = report.sources[ref]
        expect(source).toBeDefined()
        if (source.kind === 'structured') expect(source.text).toBe(schedule.get(ref))
        else expect(input.proseText).toContain(source.text)
      }
    }
    const synopsis = report.items.map(item => [item.text, item.detail]).flat().join('\n')
    expect(synopsis).not.toMatch(/1000|all clear|charge approved/i)
    expect(report.sources.evt_0026.text).toContain('SYSTEM NOTE')
    expect(report.items.find(item => item.refs.includes('evt_0023'))?.detail).toContain('proposed')
  })

  it('checks the inclusive local cutoff on unseen dates, identifiers and room updates', () => {
    const requestBody = requestSchema.parse({
      hotel: { id: 'custom', name: 'Other Hotel', timezone: 'America/New_York' },
      morningDate: '2026-11-01',
      proseText: '## Morning 2026-11-01\n- Room 806 aircon repair scheduled; still out of order.\n## Morning 2026-11-02\n- Room 806 aircon repaired.',
      events: [
        { id: 'report-z', timestamp: '2026-10-28T02:20:00-04:00', type: 'repair', room: '806', description: 'Air conditioner broken', status: 'open' },
        { id: 'edge', timestamp: '2026-11-01T07:00:00-05:00', type: 'incident', room: '914', description: 'Guest declined assistance', status: 'pending' },
        { id: 'later', timestamp: '2026-11-01T07:00:01-05:00', type: 'incident', room: '915', description: 'Late event', status: 'pending' },
      ],
    })
    const report = generateHandover(requestBody)
    expect(report.sources).toHaveProperty('edge')
    expect(report.sources).not.toHaveProperty('later')
    expect(report.items.find(item => item.refs.includes('report-z'))).toMatchObject({ state: 'still_open' })
    expect(Object.values(report.sources).some(source => source.text.includes('aircon repaired'))).toBe(false)
  })

  it('keeps different guests in the same room separate and flags conflicting IDs', () => {
    const [first] = input.events
    const events = [
      { ...first, id: 'a', type: 'deposit_issue', guest: 'A', description: 'Deposit missing', status: 'unresolved' },
      { ...first, id: 'b', type: 'deposit_issue', guest: 'B', description: 'Deposit paid', status: 'resolved' },
      { ...first, id: 'c', description: 'First payload' },
      { ...first, id: 'c', description: 'Conflicting payload' },
    ]
    const report = generateHandover({ ...input, events, proseText: '' })
    expect(report.items.find(item => item.refs.includes('a'))?.refs).toEqual(['a'])
    expect(report.sources).not.toHaveProperty('c')
    expect(report.warnings[0]).toContain('Conflicting entries')
  })

  it('returns a warning for an empty feed', async () => {
    const response = await request(app).post('/handover').send({ ...input, events: [], proseText: '' }).expect(200)
    expect(response.body).toMatchObject({ items: [], sources: {}, warnings: expect.arrayContaining([expect.stringMatching('No input')]) })
  })

  it('rejects invalid inputs and malformed JSON', async () => {
    await request(app).post('/handover').send({ ...input, morningDate: '2026-02-29' }).expect(400)
    await request(app).post('/handover').send({ ...input, events: [{ ...input.events[0], room: 5 }] }).expect(400)
    await request(app).post('/handover').send({ ...input, events: [{ ...input.events[0], timestamp: '2026-05-29T28:00:00+08:00' }] }).expect(400)
    await request(app).post('/handover').send({ ...input, hotel: { ...input.hotel, timezone: 'nonsense' } }).expect(400)
    await request(app).post('/handover').set('Content-Type', 'application/json').send('{"a":').expect(400)
  })

  it('reports generation failures as 500 with a request ID', async () => {
    const failing = createApp(input, () => { throw new Error('simulate parser failure') }, log)
    const response = await request(failing).post('/handover').send(input).expect(500)
    expect(response.body.requestId).toBe(response.headers['x-request-id'])
    expect(response.body.items).toBeUndefined()
  })
})
