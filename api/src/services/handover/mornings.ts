import { DateTime } from 'luxon'
import type { DemoFeed } from '../../../../shared/handover.js'
import { hotelZone } from '../../utils/hotel-zone.js'
import { extractProse, extractStructured } from './evidence.js'

// A carry-over alone is not evidence that a new shift has submitted its log.
export function availableMornings(feed: DemoFeed, now: DateTime = DateTime.utc()) {
  const local = now.setZone(hotelZone(feed.hotel.timezone))
  const morning = (local.hour < 7 ? local.minus({ days: 1 }) : local).startOf('day')
  const cutoff = morning.set({ hour: 7 })
  const ignoreWarning = () => {}
  const events = extractStructured(feed.events, morning, cutoff, ignoreWarning)
  const latest = events.reduce((last, event) => Math.max(last, event.at), -Infinity)
  const anchor = events.length ? DateTime.fromMillis(latest, { zone: local.zone }) : morning
  const prose = extractProse(feed.proseText, morning, cutoff, ignoreWarning, anchor)
  return [...new Set([...events, ...prose].map(entry => entry.source.shiftMorning))].sort()
}

export function morningAccess(feed: DemoFeed, date: string) {
  const mornings = availableMornings(feed)
  if (!mornings.includes(date)) return 'missing'
  return mornings.at(-1) === date ? 'current' : 'archived'
}
