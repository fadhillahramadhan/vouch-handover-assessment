import { readFile } from 'node:fs/promises'
import { createApp } from './app.js'
import { requestSchema } from './contract.js'
import { connectDatabase } from './database.js'
import { managerRoutes } from './login.js'

const fixture = JSON.parse(await readFile('data/events.json', 'utf8'))
const proseText = await readFile('data/night-logs.md', 'utf8')
const input = requestSchema.omit({ morningDate: true }).parse({ ...fixture, proseText })
const port = Number(process.env.PORT ?? 3000)
const manager = process.env.MYSQL_URL
  ? managerRoutes(connectDatabase(process.env.MYSQL_URL), process.env.SESSION_SECRET ?? '', input, process.env.NODE_ENV === 'production')
  : undefined
const app = createApp(input, undefined, undefined, manager)
app.listen(port, process.env.HOST ?? '0.0.0.0', () => {
  console.log(JSON.stringify({ stage: 'ready', port }))
})
