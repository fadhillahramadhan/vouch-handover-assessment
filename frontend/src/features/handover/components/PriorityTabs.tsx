import type { Item } from '../../../../../shared/handover.js'
import { priorityLabels, type Filter } from '../labels.js'

export function PriorityTabs({ items, filter, changeFilter }: {
  items: Item[]
  filter: Filter
  changeFilter: (filter: Filter) => void
}) {
  return (
      <div className="tabs" aria-label="Filter priorities">
        {(['all', ...Object.keys(priorityLabels)] as Filter[]).map(key => <button key={key} aria-pressed={filter === key} onClick={() => { changeFilter(key) }}>
          {key === 'all' ? 'All items' : priorityLabels[key]}
          <span className={'count ' + key}>{key === 'all' ? items.length : items.filter(item => item.priority === key).length}</span>
        </button>)}
      </div>
  )
}
