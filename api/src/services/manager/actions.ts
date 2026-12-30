import { allowedActions, type Action, type ActionInput, type FollowUp, type FollowUps } from '../../../../shared/actions.js'
import type { DemoFeed } from '../../../../shared/handover.js'
import type { Identity } from '../../models/manager.js'
import type { actionModel } from '../../models/action.js'
import { issueFor } from '../../models/issue.js'
import { analyzeHandover, itemText } from '../handover/reconcile.js'
import { morningAccess } from '../handover/mornings.js'

function targets(fixture: DemoFeed, morningDate: string) {
  const { report, archived, observations, closedRefs } = analyzeHandover({ ...fixture, morningDate })
  return [...report.items, ...archived].map(item => {
    const ref = item.refs[0]
    // Further notes on unfinished work keep the manager's progress until the desk confirms closure.
    function status(last?: Action): FollowUp['status'] {
      if (last?.sourceRef === ref) return last.status
      if (closedRefs.has(ref)) return 'resolved'
      if (!last || last.status === 'resolved') return 'open'
      const closedSince = item.refs.some(id => {
        const obs = observations.get(id)!
        return obs.category === observations.get(ref)!.category && obs.status === 'resolved'
          && obs.source.shiftMorning > last.morningDate
      })
      return closedSince ? 'open' : last.status
    }
    function progress(history: Action[]): FollowUp {
      const currentStatus = status(history[0])
      const source = observations.get(ref)!
      const closedInLog = closedRefs.has(ref)
      return {
        status: currentStatus, history,
        activeTitle: closedInLog && currentStatus !== 'resolved' ? itemText(source, false) : undefined,
        sourceResolvedOn: closedInLog ? source.source.shiftMorning : undefined,
        archived: archived.includes(item) ? {
          item, sources: Object.fromEntries(item.refs.map(id => [id, observations.get(id)!.source])),
        } : undefined,
      }
    }
    return { ref, issue: issueFor(item, observations), status, progress }
  })
}

export function managerActionService(model: ReturnType<typeof actionModel>, fixture: DemoFeed) {
  return {
    async list(account: Identity, morningDate: string): Promise<FollowUps | undefined> {
      if (account.hotelCode !== fixture.hotel.id || morningAccess(fixture, morningDate) === 'missing') return
      const items = targets(fixture, morningDate)
      const all = await model.list(account.hotelId, morningDate, items.map(entry => entry.issue.key))
      return Object.fromEntries(items.map(({ ref, issue, progress }) => [ref, progress(all.get(issue.key) ?? [])]))
    },
    async record(account: Identity, input: ActionInput) {
      if (account.hotelCode !== fixture.hotel.id) return
      const access = morningAccess(fixture, input.morningDate)
      if (access === 'missing') return
      if (access === 'archived') return 'read-only'
      const target = targets(fixture, input.morningDate).find(entry => entry.ref === input.sourceRef)
      if (!target) return
      const history = await model.record(account, target.issue, input, last =>
        (last?.id ?? null) === input.previousId && allowedActions(target.status(last)).includes(input.status),
      )
      if (!history) return 'conflict'
      return target.progress(history)
    },
  }
}
