import type { ActionInput, FollowUp, FollowUps } from '../../../../../shared/actions.js'
import { getJson } from '../../../services/http.js'

export function fetchFollowUps(date: string, signal: AbortSignal) {
  return getJson<FollowUps>('/manager/actions?morningDate=' + encodeURIComponent(date), { signal })
}

export function recordAction(input: ActionInput) {
  return getJson<FollowUp>('/manager/actions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  })
}
