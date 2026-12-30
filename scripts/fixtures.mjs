import { mkdir, writeFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import process from 'node:process'
/* global fetch, AbortSignal */

const revision = 'b176efc5b0d4f1c65fd4c9cbfc74b8f48e3f765f'
const base = 'https://raw.githubusercontent.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment/' + revision + '/data/'
await mkdir('data', { recursive: true })
for (const file of ['events.json', 'night-logs.md']) {
  try {
    const response = await fetch(base + file, { signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error('Could not fetch ' + file + ' (' + response.status + ')')
    await writeFile('data/' + file, Buffer.from(await response.arrayBuffer()), { flag: 'wx' })
    process.stdout.write('Fetched ' + file + '\n')
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    process.stdout.write('Kept existing data/' + file + '\n')
  }
}
