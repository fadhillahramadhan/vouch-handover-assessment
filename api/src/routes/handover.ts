import { Router } from 'express'
import type { ReturnTypeOfHandoverController } from '../controllers/handover.js'
import { jsonOnly } from '../middleware/json-only.js'

export function handoverRoutes(controller: ReturnTypeOfHandoverController) {
  const router = Router()
  router.get('/demo-input', controller.demoInput)
  router.post('/handover', jsonOnly, controller.createReport)
  return router
}
