export const priorityLabels = { act: 'Act now', pending: 'Pending', fyi: 'FYI' } as const
export const stateLabels = {
  still_open: 'Still open', newly_resolved: 'Newly resolved',
  new_tonight: 'New tonight', resolved_earlier: 'Resolved earlier',
} as const
export type Filter = 'all' | keyof typeof priorityLabels
