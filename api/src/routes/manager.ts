import { Router, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { managerController } from '../controllers/manager.js'
import type { actionController } from '../controllers/actions.js'
import { jsonOnly } from '../middleware/json-only.js'
import { managerOnly } from '../middleware/manager-only.js'

export function managerRoutes(
  controller: ReturnType<typeof managerController>,
  actions: ReturnType<typeof actionController>,
  sessionMiddleware: RequestHandler,
) {
  const router = Router()
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  router.use(sessionMiddleware)
  router.get('/session', controller.current)
  router.post('/login', jsonOnly, rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again later.' },
  }), controller.login)
  router.post('/logout', jsonOnly, controller.logout)
  router.get('/actions', managerOnly, actions.list)
  router.post('/actions', managerOnly, jsonOnly, actions.record)
  router.get('/reports', managerOnly, controller.list)
  router.post('/reports', managerOnly, jsonOnly, controller.save)
  router.get('/reports/:id', managerOnly, controller.get)
  return router
}
