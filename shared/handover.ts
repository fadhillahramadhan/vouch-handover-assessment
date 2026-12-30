export const issueStates = ['still_open', 'newly_resolved', 'new_tonight', 'resolved_earlier'] as const
export const priorities = ['act', 'pending', 'fyi'] as const
export type State = typeof issueStates[number]
export type Priority = typeof priorities[number]

export interface FeedEvent {
  id: string
  timestamp: string
  type: string
  room?: string | null
  guest?: string | null
  description: string
  status?: string
}

export interface HandoverRequest {
  hotel: { id: string; name: string; timezone: string }
  events: FeedEvent[]
  proseText: string
  morningDate: string
}
export type DemoFeed = Omit<HandoverRequest, 'morningDate'>

export interface Source {
  text: string
  kind: 'structured' | 'prose'
  timestamp?: string
  shiftMorning: string
}
export interface Item {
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
