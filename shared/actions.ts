import type { Item, Source } from './handover.js'

export const actionTypes = ['acknowledged', 'in_progress', 'resolved', 'reopened'] as const
export type ActionType = typeof actionTypes[number]
export type FollowUpStatus = 'open' | ActionType

export interface ActionInput {
  morningDate: string
  sourceRef: string
  status: ActionType
  note: string
  previousId: string | null
}

export interface Action extends Omit<ActionInput, 'previousId'> {
  id: string
  author: string
  createdAt: string
}

export interface FollowUp {
  status: FollowUpStatus
  activeTitle?: string
  sourceResolvedOn?: string
  archived?: { item: Item; sources: Record<string, Source> }
  history: Action[]
}

export type FollowUps = Record<string, FollowUp>

export function allowedActions(status: FollowUpStatus): ActionType[] {
  if (status === 'resolved') return ['reopened']
  if (status === 'in_progress') return ['resolved']
  if (status === 'acknowledged') return ['in_progress', 'resolved']
  return ['acknowledged', 'in_progress', 'resolved']
}

export function needsNote(status: ActionType) {
  return status === 'resolved' || status === 'reopened'
}
