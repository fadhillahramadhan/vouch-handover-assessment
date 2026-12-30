import { readFile } from 'node:fs/promises'
import { setTimeout } from 'node:timers/promises'
import { strict as assert } from 'node:assert'
import { argv } from 'node:process'
import console from 'node:console'
/* global fetch, AbortSignal */

const base = argv[2]?.replace(/\/+$/, '')
if (!base) throw new Error('Provide a base URL')
const options = () => ({
  signal: AbortSignal.timeout(4000),
  headers: { 'ngrok-skip-browser-warning': 'assessment-smoke' },
})
let ready = false
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    ready = (await fetch(base + '/healthz', options())).ok
  } catch {
    ready = false
  }
  if (ready) break
  await setTimeout(1000)
}
assert.ok(ready, 'Service health endpoint did not become ready')
const page = await fetch(base + '/', options())
assert.ok(page.ok)
assert.match(await page.text(), /<title>Morning handover/)
const data = JSON.parse(await readFile('data/events.json', 'utf8'))
const reply = await fetch(base + '/handover', {
  ...options(), method: 'POST',
  headers: { ...options().headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ hotel: data.hotel, events: data.events, proseText: await readFile('data/night-logs.md', 'utf8'), morningDate: '2026-05-30' }),
})
assert.ok(reply.ok)
const report = await reply.json()
assert.equal(report.morningDate, '2026-05-30')
assert.ok(report.items.some(item => item.state === 'still_open' && item.refs.includes('evt_0018')))
assert.ok(report.items.some(item => item.state === 'resolved_earlier' && item.refs.includes('evt_0013')))
assert.ok(report.items.every(item => item.refs.length && item.refs.every(ref => report.sources[ref]?.text)))
console.log('Browser page and handover API passed smoke checks at', base)
