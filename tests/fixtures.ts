import { readFileSync } from 'node:fs'
import { requestSchema } from '../src/server/contract.js'

export const input = requestSchema.parse({
  ...JSON.parse(readFileSync('data/events.json', 'utf8')),
  proseText: readFileSync('data/night-logs.md', 'utf8'),
  morningDate: '2026-05-30',
})
