import type { DemoFeed, Report } from '../../../../../shared/handover.js'
import { getJson } from '../../../services/http.js'

export function fetchDemoFeed(signal: AbortSignal) {
  return getJson<DemoFeed & { mornings: string[] }>('/demo-input', { signal })
}

export function fetchHandover(feed: DemoFeed, morningDate: string, signal: AbortSignal) {
  return getJson<Report>('/handover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hotel: feed.hotel, events: feed.events, proseText: feed.proseText, morningDate }),
    signal,
  })
}
