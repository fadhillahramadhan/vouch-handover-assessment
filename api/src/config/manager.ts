import type { Pool } from 'mysql2/promise'
import type { DemoFeed } from '../../../shared/handover.js'
import { managerController } from '../controllers/manager.js'
import { actionController } from '../controllers/actions.js'
import { actionModel } from '../models/action.js'
import { managerActionService } from '../services/manager/actions.js'
import { hotelSession } from '../middleware/hotel-session.js'
import { managerModel } from '../models/manager.js'
import { reportModel } from '../models/report.js'
import { managerRoutes } from '../routes/manager.js'
import { managerAuthService } from '../services/manager/auth.js'
import { managerReportService } from '../services/manager/reports.js'

export function configureManager(pool: Pool, secret: string, fixture: DemoFeed, secure: boolean, reviewerPassword?: string) {
  const auth = managerAuthService(managerModel(pool), fixture.hotel.id, reviewerPassword)
  const actions = actionController(managerActionService(actionModel(pool), fixture))
  const reports = managerReportService(reportModel(pool), fixture)
  const controller = managerController(auth, reports, secure)
  return managerRoutes(controller, actions, hotelSession(pool, secret, secure))
}
