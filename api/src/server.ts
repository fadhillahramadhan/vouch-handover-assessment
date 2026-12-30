import { readFile } from 'node:fs/promises'
import { createApp } from './app.js'
import { requestSchema } from './controllers/handover-validation.js'
import { connectDatabase } from './database/connection.js'
import { configureManager } from './config/manager.js'
import { runtime } from './config/runtime.js'

const fixture = JSON.parse(await readFile('data/events.json', 'utf8'))
const proseText = await readFile('data/night-logs.md', 'utf8')
const input = requestSchema.omit({ morningDate: true }).parse({ ...fixture, proseText })
const manager = runtime.databaseUrl
  ? configureManager(connectDatabase(runtime.databaseUrl), runtime.sessionSecret, input, runtime.production, runtime.reviewerPassword)
  : undefined
const app = createApp(input, undefined, undefined, manager)
app.listen(runtime.port, runtime.host, () => {
  console.log(JSON.stringify({ stage: 'ready', port: runtime.port }))
})
