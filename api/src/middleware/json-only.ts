import type { NextFunction, Request, Response } from 'express'

export function jsonOnly(req: Request, res: Response, next: NextFunction) {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Send a JSON request.' })
    return
  }
  next()
}
