import type { Report } from '../../../../../shared/handover.js'
import { getJson } from '../../../services/http.js'

export interface SavedReport { id: string; morningDate: string }

export function fetchSavedReports(signal: AbortSignal) {
  return getJson<SavedReport[]>('/manager/reports', { signal })
}

export function fetchSavedReport(id: string) {
  return getJson<Report>('/manager/reports/' + encodeURIComponent(id))
}

export function saveHandover(morningDate: string) {
  return getJson<SavedReport>('/manager/reports', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ morningDate }),
  })
}
