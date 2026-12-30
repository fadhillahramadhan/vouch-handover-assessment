import type { FollowUp, FollowUps, FollowUpStatus } from '../../../../shared/actions.js'
import type { Item, Report } from '../../../../shared/handover.js'
import type { Filter } from '../handover/labels.js'
import { statusLabels } from './labels.js'

export const stages = ['all', 'open', 'acknowledged', 'in_progress', 'resolved', 'reopened'] as const
export type Stage = 'all' | FollowUpStatus
export const stageNames = { all: 'All', ...statusLabels }

export function resolutionDate(entry: FollowUp) {
  const action = entry.history.find(update => update.status === 'resolved')
  if (!action || (entry.sourceResolvedOn && entry.sourceResolvedOn > action.morningDate)) return entry.sourceResolvedOn
  return action.morningDate
}

function searchText(item: Item, entry: FollowUp, report: Report) {
  const sources = entry.archived?.sources ?? report.sources
  return [
    item.room && 'Room ' + item.room, item.text, item.detail,
    ...item.refs.map(ref => sources[ref]?.text),
    ...entry.history.map(action => action.author + ' ' + action.note),
  ].join(' ').toLowerCase()
}

export function boardItems(report: Report, entries: FollowUps, history: boolean, query: string, priority: Filter) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const archived = Object.values(entries).flatMap(entry => entry.archived ? [entry.archived.item] : [])
  const items = [...report.items, ...archived].map(item => {
    const title = entries[item.refs[0]].activeTitle
    return title ? { ...item, text: title } : item
  }).filter(item => {
    const entry = entries[item.refs[0]]
    const date = resolutionDate(entry)
    if (history ? !date : entry.status === 'resolved' && date !== report.morningDate) return false
    if (priority !== 'all' && item.priority !== priority) return false
    if (!terms.length) return true
    const text = searchText(item, entry, report)
    return terms.every(term => text.includes(term))
  })
  if (history) {
    const date = (item: Item) => resolutionDate(entries[item.refs[0]])!
    items.sort((a, b) => date(b).localeCompare(date(a)))
  }
  // Tab counts and cards use exactly the same array and server status.
  const byStage = (stage: Stage) => stage === 'all' ? items : items.filter(item => entries[item.refs[0]].status === stage)
  return byStage
}
