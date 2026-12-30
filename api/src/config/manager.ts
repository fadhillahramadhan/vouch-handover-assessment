import type { Pool } from 'mysql2/promise'
import type { DemoFeed } from '../../../shared/handover.js'
import { managerController } from '../controllers/manager.js'
import { hotelSession } from '../middleware/hotel-session.js'
import { managerModel } from '../models/manager.js'
import { reportModel } from '../models/report.js'
import { managerRoutes } from '../routes/manager.js'
import { managerAuthService } from '../services/manager/auth.js'
import { managerReportService } from '../services/manager/reports.js'

export function configureManager(pool: Pool, secret: string, fixture: DemoFeed, secure: boolean) {
  const auth = managerAuthService(managerModel(pool))
  const reports = managerReportService(reportModel(pool), fixture)
  const controller = managerController(auth, reports, secure)
  return managerRoutes(controller, hotelSession(pool, secret, secure))
}
