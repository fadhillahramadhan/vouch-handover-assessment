import express, { type ErrorRequestHandler, type Router } from 'express'
import { randomUUID } from 'node:crypto'
import pino from 'pino'
import { resolve } from 'node:path'
import { requestSchema, type HandoverRequest, type Report } from './contract.js'
import { generateHandover } from './handover.js'

export function createApp(
  fixture: Omit<HandoverRequest, 'morningDate'>,
  generate: (input: HandoverRequest) => Report = generateHandover,
  log = pino({ level: process.env.LOG_LEVEL ?? 'info' }),
  manager?: Router,
) {
  const app = express()
  app.disable('x-powered-by')
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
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
  app.get('/demo-input', (_req, res) => res.json(fixture))
  app.post('/handover', (req, res) => {
    const requestId = res.locals.requestId as string
    const parsed = requestSchema.safeParse(req.body)
    if (!parsed.success) {
      const paths = parsed.error.issues.slice(0, 8).map(issue => ({ field: issue.path.join('.'), reason: issue.code }))
      log.warn({ requestId, stage: 'validation', reason: 'invalid_input', paths })
      res.status(400).json({ error: 'Invalid handover request.', requestId, fields: paths })
      return
    }
    const input = parsed.data
    const context = {
      requestId, hotel: input.hotel.id, morning: input.morningDate,
      eventCount: input.events.length, proseLength: input.proseText.length,
    }
    const started = Date.now()
    try {
      const report = generate(input)
      log.info({
        ...context, stage: 'generated', itemCount: report.items.length,
        warningCount: report.warnings.length, elapsedMs: Date.now() - started,
      })
      res.set('Cache-Control', 'no-store').json(report)
    } catch {
      log.error({ ...context, stage: 'generation', reason: 'generation_failed' })
      res.status(500).json({ error: 'Could not generate the handover. Try again.', requestId })
    }
  })
  if (manager) app.use('/manager', manager)
  else {
    app.get('/manager/session', (_req, res) => res.json({}))
    app.post('/manager/login', (_req, res) => res.status(503).json({ error: 'Manager sign-in requires a configured MySQL database.' }))
  }
  app.use(express.static(resolve('dist/web')))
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
