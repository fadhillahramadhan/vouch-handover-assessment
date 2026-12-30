import type { Item } from '../../../../../shared/handover.js'
import type { FollowUps } from '../../../../../shared/actions.js'
import { Icon } from '../../../components/common/Icon.js'
import { displayDate, sourceLabel } from '../../../utils/date.js'
import { statusLabels } from '../labels.js'
import { resolutionDate } from '../board.js'

interface Props {
  items: Item[]
  entries: FollowUps
  selected?: Item
  select: (item: Item) => void
  history: boolean
  morningDate: string
  timezone?: string
}

export function ResolutionList({ items, entries, selected, select, history, morningDate, timezone }: Props) {
  return <section className="group">
    <h2>{history ? 'Resolution history through ' : 'Resolved · '}{displayDate(morningDate)}{!history && ' handover'}</h2>
    {history && <p className="history-hint">Last resolution for each issue. Badges show its status on {displayDate(morningDate)}.</p>}
    <div className="list">{items.map(item => {
      const entry = entries[item.refs[0]]
      const date = resolutionDate(entry)!
      const resolution = entry.history.find(action => action.status === 'resolved' && action.morningDate === date)
      return <button key={item.refs[0]} className={'item' + (item === selected ? ' selected' : '')} onClick={() => select(item)}>
        <div className={entry.status === 'resolved' ? 'symbol done' : 'symbol'}><Icon name={entry.status === 'resolved' ? 'check' : 'history'}/></div>
        <div className="item-text"><b>{item.text}</b>
          <p>{resolution?.note || item.detail}</p>
          <div className="meta">
            {item.room && <strong>Room {item.room}</strong>}
            <span className={'status-pill ' + entry.status}>{statusLabels[entry.status]}</span>
            {history && <span>Closed {displayDate(date)}</span>}
            <span>{resolution ? resolution.author + ' · Logged ' + sourceLabel(date, resolution.createdAt, timezone) : 'Front desk log'}</span>
          </div>
        </div>
        <Icon name="caret" size={16}/>
      </button>
    })}</div>
  </section>
}
