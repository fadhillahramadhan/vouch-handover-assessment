import type { Request, Response } from 'express'
import type { Logger } from 'pino'
import { requestSchema } from './handover-validation.js'
import { availableMornings } from '../services/handover/mornings.js'
import type { DemoFeed, HandoverRequest, Report } from '../../../shared/handover.js'

export function handoverController(fixture: DemoFeed, generate: (input: HandoverRequest) => Report, log: Logger) {
  const demoInput = (_req: Request, res: Response) => res.json({ ...fixture, mornings: availableMornings(fixture) })

  function createReport(req: Request, res: Response) {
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
  }
  return { demoInput, createReport }
}

export type ReturnTypeOfHandoverController = ReturnType<typeof handoverController>
