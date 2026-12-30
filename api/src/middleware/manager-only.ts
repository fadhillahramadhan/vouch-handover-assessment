import type { NextFunction, Request, Response } from 'express'
import './hotel-session.js'

export function managerOnly(req: Request, res: Response, next: NextFunction) {
  if (!req.session.identity) {
    res.status(401).json({ error: 'Sign in to access saved reports.' })
    return
  }
  next()
}
