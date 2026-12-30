import type { Request, Response } from 'express'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { managerAuthService } from '../services/manager/auth.js'
import type { managerReportService } from '../services/manager/reports.js'
import { cookieName } from '../middleware/hotel-session.js'
import { morningSchema } from './handover-validation.js'

const loginInput = z.object({
  hotel: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(512),
}).or(z.strictObject({ reviewer: z.literal(true) }))

export function managerController(
  auth: ReturnType<typeof managerAuthService>,
  reports: ReturnType<typeof managerReportService>,
  secure: boolean,
) {

  const current = (req: Request, res: Response) => {
    const manager = req.session.identity
    res.json({ manager: manager && { name: manager.name }, reviewerEmail: auth.reviewerEmail })
  }
  const login = async (req: Request, res: Response) => {
    const input = loginInput.safeParse(req.body)
    if (!input.success) {
      res.status(400).json({ error: 'Enter a valid email address and password.' })
      return
    }
    const identity = await auth.authenticate(input.data)
    if (!identity) {
      res.status(401).json({ error: 'Check your email and password and try again.' })
      return
    }
    await promisify(req.session.regenerate).call(req.session)
    req.session.identity = identity
    await promisify(req.session.save).call(req.session)
    res.json({ manager: { name: identity.name } })
  }
  const logout = async (req: Request, res: Response) => {
    await promisify(req.session.destroy).call(req.session)
    res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', secure })
    res.json({ ok: true })
  }
  const list = async (req: Request, res: Response) => {
    res.json(await reports.list(req.session.identity!))
  }
  const save = async (req: Request, res: Response) => {
    const date = morningSchema.safeParse(req.body?.morningDate)
    if (!date.success) {
      res.status(400).json({ error: 'Choose a valid morning.' })
      return
    }
    const saved = await reports.save(req.session.identity!, date.data)
    if (!saved) {
      res.status(409).json({ error: 'Only the latest completed handover can be saved.' })
      return
    }
    res.status(201).json(saved)
  }
  const get = async (req: Request, res: Response) => {
    const id = z.uuid().safeParse(req.params.id)
    const report = id.success ? await reports.get(req.session.identity!, id.data) : undefined
    if (!report) {
      res.status(404).json({ error: 'Saved report not found.' })
      return
    }
    res.json(report)
  }
  return { current, login, logout, list, save, get }
}
