import { getJson } from '../../../services/http.js'

export type Manager = { name: string }

export function fetchManager(signal: AbortSignal) {
  return getJson<{ manager?: Manager; reviewerEmail?: string }>('/manager/session', { signal })
}

export function loginManager(form: { email: string; password: string } | { reviewer: true }) {
  return getJson<{ manager: Manager }>('/manager/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(form),
  })
}

export function logoutManager() {
  return getJson<{ ok: boolean }>('/manager/logout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
  })
}
