import type { FollowUpStatus, ActionType } from '../../../../shared/actions.js'

export const statusLabels: Record<FollowUpStatus, string> = {
  open: 'Open', acknowledged: 'Acknowledged', in_progress: 'In progress', resolved: 'Resolved', reopened: 'Reopened',
}
export const actionLabels: Record<ActionType, string> = {
  acknowledged: 'Acknowledge', in_progress: 'Start work', resolved: 'Mark as resolved', reopened: 'Reopen',
}
