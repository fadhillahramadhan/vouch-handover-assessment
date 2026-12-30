import { Icon } from '../../../components/common/Icon.js'
import { priorityLabels, type Filter } from '../../handover/labels.js'
import { stageNames, stages, type Stage } from '../board.js'

interface Props {
  stage: Stage
  priority: Filter
  query: string
  history: boolean
  count: (stage: Stage) => number
  onStage: (stage: Stage) => void
  onPriority: (value: Filter) => void
  onSearch: (query: string) => void
  toggleHistory: () => void
}

export function BoardFilters({ stage, priority, query, history, count, onStage, onPriority, onSearch, toggleHistory }: Props) {
  return <div className="board-filters">
    <div className="board-tools">
      <label className="search-box">
        <Icon name="search" size={19}/>
        <input type="search" aria-label="Search handover" placeholder="Search by room, issue, note or staff name"
          value={query} onChange={event => onSearch(event.currentTarget.value)}/>
      </label>
      <select aria-label="Filter by priority" value={priority} onChange={event => onPriority(event.currentTarget.value as Filter)}>
        <option value="all">All priorities</option>
        {Object.entries(priorityLabels).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
      </select>
      <button className="history-toggle" onClick={toggleHistory}>
        <Icon name={history ? 'back' : 'history'}/>{history ? 'Back to handover' : 'Resolved history'}
      </button>
    </div>
    {!history && <div className="tabs work-tabs" role="group" aria-label="Filter by status">
      {stages.map(key => <button key={key} aria-pressed={stage === key} onClick={() => onStage(key)}>
        {stageNames[key]} <span className={'status-pill ' + key}>{count(key)}</span>
      </button>)}
    </div>}
  </div>
}
