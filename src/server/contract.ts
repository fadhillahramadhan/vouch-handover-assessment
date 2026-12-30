import { DateTime } from 'luxon'
import { z } from 'zod'

export const issueStates = ['still_open', 'newly_resolved', 'new_tonight', 'resolved_earlier'] as const
export const priorities = ['act', 'pending', 'fyi'] as const

export const morningSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
  value => DateTime.fromISO(value, { zone: 'UTC' }).isValid,
  'Invalid calendar date',
)
export const hotelSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(180),
  timezone: z.string().max(64).refine(
    value => value !== 'local' && DateTime.utc().setZone(hotelZone(value)).isValid,
    'Provide an IANA zone or UTC offset',
  ),
})
export const eventSchema = z.object({
  id: z.string().min(1).max(155).refine(id => id.trim() === id && !id.startsWith('prose:')),
  timestamp: z.string().max(42).refine(
    value => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(value)
      && DateTime.fromISO(value, { setZone: true }).isValid,
    'Provide an ISO timestamp with an explicit UTC offset',
  ),
  type: z.string().trim().min(1).max(80),
  room: z.string().trim().min(1).max(32).nullable().optional(),
  guest: z.string().trim().max(250).nullable().optional(),
  description: z.string().max(16000).refine(value => Boolean(value.trim()), 'Description is required'),
  status: z.string().trim().min(1).max(64).optional(),
})
export const requestSchema = z.object({
  hotel: hotelSchema,
  events: z.array(eventSchema).max(5000),
  proseText: z.string().max(400000),
  morningDate: morningSchema,
})

export type FeedEvent = z.infer<typeof eventSchema>
export type HandoverRequest = z.infer<typeof requestSchema>
export type State = typeof issueStates[number]
export type Priority = typeof priorities[number]
export type Source = {
  text: string
  kind: 'structured' | 'prose'
  timestamp?: string
  shiftMorning: string
}
export type Item = {
  text: string
  detail?: string
  room?: string
  priority: Priority
  state: State
  refs: string[]
}
export interface Report {
  morningDate: string
  cutoff: string
  items: Item[]
  sources: Record<string, Source>
  warnings: string[]
}

export function hotelZone(timezone: string) {
  return /^[+-]\d{2}:\d{2}$/.test(timezone) ? 'UTC' + timezone : timezone
}
