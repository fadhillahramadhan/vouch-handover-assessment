import type { Request, Response } from 'express'
import { z } from 'zod'
import { actionTypes, needsNote } from '../../../shared/actions.js'
import type { managerActionService } from '../services/manager/actions.js'
import { morningSchema } from './handover-validation.js'

const actionInput = z.object({
  morningDate: morningSchema,
  sourceRef: z.string().min(1).max(160),
  status: z.enum(actionTypes),
  note: z.string().trim().max(1000).default(''),
  previousId: z.uuid().nullable(),
}).refine(input => !needsNote(input.status) || input.note.length > 0)

export function actionController(actions: ReturnType<typeof managerActionService>) {
  return {
    async list(req: Request, res: Response) {
      const date = morningSchema.safeParse(req.query.morningDate)
      if (!date.success) return res.status(400).json({ error: 'Choose a valid morning.' })
      const result = await actions.list(req.session.identity!, date.data)
      if (!result) return res.status(404).json({ error: 'Handover not found.' })
      res.json(result)
    },
    async record(req: Request, res: Response) {
      const input = actionInput.safeParse(req.body)
      if (!input.success) return res.status(400).json({ error: 'Check the update and include a note when resolving or reopening an item.' })
      const result = await actions.record(req.session.identity!, input.data)
      if (!result) return res.status(404).json({ error: 'Handover item not found.' })
      if (result === 'read-only') return res.status(409).json({ error: 'Past handovers are read-only. Open the latest handover to update this issue.' })
      if (result === 'conflict') return res.status(409).json({ error: 'The status has changed. Refresh to review the latest update.' })
      res.status(201).json(result)
    },
  }
}
