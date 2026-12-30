import type { DemoFeed } from '../../../../shared/handover.js'
import type { Identity } from '../../models/manager.js'
import type { reportModel } from '../../models/report.js'
import { analyzeHandover } from '../handover/reconcile.js'
import { morningAccess } from '../handover/mornings.js'

export function managerReportService(model: ReturnType<typeof reportModel>, fixture: DemoFeed) {
  return {
    list: model.list,
    get: model.get,
    save(account: Identity, morningDate: string) {
      if (account.hotelCode !== fixture.hotel.id || morningAccess(fixture, morningDate) !== 'current') return
      const analysis = analyzeHandover({ ...fixture, morningDate })
      return model.save(account, analysis, fixture.hotel.timezone)
    },
  }
}
