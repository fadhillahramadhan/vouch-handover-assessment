import express, { type ErrorRequestHandler, type Router } from 'express'
import { randomUUID } from 'node:crypto'
import pino from 'pino'
import { resolve } from 'node:path'
import type { HandoverRequest, Report } from '../../shared/handover.js'
import { handoverController } from './controllers/handover.js'
import { handoverRoutes } from './routes/handover.js'
import { runtime } from './config/runtime.js'
import { generateHandover } from './services/handover/reconcile.js'

export function createApp(
  fixture: Omit<HandoverRequest, 'morningDate'>,
  generate: (input: HandoverRequest) => Report = generateHandover,
  log = pino({ level: process.env.LOG_LEVEL ?? 'info' }),
  manager?: Router,
) {
  const app = express()
  app.disable('x-powered-by')
  if (runtime.trustProxy) app.set('trust proxy', 1)
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'no-referrer')
    res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'")
    res.locals.requestId = randomUUID()
    res.set('X-Request-ID', res.locals.requestId)
    next()
  })
  app.use(express.json({ limit: '1mb' }))
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }))
  app.use(handoverRoutes(handoverController(fixture, generate, log)))
  if (manager) app.use('/manager', manager)
  else {
    app.get('/manager/session', (_req, res) => res.json({}))
    app.post('/manager/login', (_req, res) => res.status(503).json({ error: 'Manager sign-in requires a configured MySQL database.' }))
  }
  app.use(express.static(resolve('dist/web')))
  app.get('/login', (_req, res) => res.sendFile(resolve('dist/web/index.html')))
  // Express identifies error handlers by their four-argument signature.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const requestId = res.locals.requestId as string
    const large = error.type === 'entity.too.large'
    const badJson = error.type === 'entity.parse.failed'
    const status = large ? 413 : badJson ? 400 : 500
    const databaseCode = typeof error?.code === 'string' && /^ER_[A-Z0-9_]+$/.test(error.code) ? error.code : undefined
    log.warn({ requestId, stage: 'request', reason: large ? 'body_too_large' : badJson ? 'invalid_json' : 'request_failed', databaseCode })
    res.status(status).json({ error: large ? 'Request is too large.' : badJson ? 'Malformed JSON.' : 'The request failed.', requestId })
  }
  app.use(onError)
  return app
}
