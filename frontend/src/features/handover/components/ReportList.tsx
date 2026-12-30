import type { Item } from '../../../../../shared/handover.js'
import { Icon } from '../../../components/common/Icon.js'
import { priorityLabels, stateLabels, type Filter } from '../labels.js'
import type { FollowUp, FollowUps } from '../../../../../shared/actions.js'
import { statusLabels } from '../../actions/labels.js'
import { sourceLabel } from '../../../utils/date.js'

function Update({ entry, timezone }: { entry: FollowUp; timezone?: string }) {
  const last = entry.history[0]
  return <>
    <span className={'status-pill ' + entry.status}>{statusLabels[entry.status]}</span>
    {last?.status === entry.status && <span>{last.author} · Logged {sourceLabel(last.morningDate, last.createdAt, timezone)}</span>}
  </>
}

export function ReportList({ items, filter, activeIndex, selectItem, followUps, timezone, readOnly }: {
  items: Item[]
  filter: Filter
  activeIndex: number
  selectItem: (index: number) => void
  followUps?: FollowUps
  timezone?: string
  readOnly?: boolean
}) {
  const visiblePriorities = (Object.keys(priorityLabels) as (keyof typeof priorityLabels)[])
    .filter(priority => filter === 'all' || filter === priority)
  return (
          <div>
            {visiblePriorities.map(priority => {
              const group = items.map((item, index) => ({ item, index })).filter(({ item }) => item.priority === priority)
              if (!group.length) return null
              return <section className="group" key={priority}>
                <h2><span className={priority}><Icon name={priority === 'act' ? 'alert' : priority === 'pending' ? 'clock' : 'info'} size={21}/></span>
                  {readOnly && priority === 'act' ? 'Urgent at handover' : priorityLabels[priority]}<span className={'count ' + priority}>{group.length}</span></h2>
                <div className="list">{group.map(({ item, index }) => <button
                  className={'item' + (activeIndex === index ? ' selected' : '')}
                  key={index} onClick={() => { selectItem(index) }}>
                  <div className="symbol"><Icon name="file"/></div>
                  <div className="item-text">
                    <b>{item.text}</b>
                    {item.detail && <p>{item.detail}</p>}
                    <div className="meta">
                      {item.room && <strong>Room {item.room}</strong>}
                      {followUps ? <Update entry={followUps[item.refs[0]]} timezone={timezone}/>
                        : <span>{stateLabels[item.state]}</span>}
                      {followUps && item.state === 'still_open' && <span className="carry-over"><Icon name="history" size={14}/> Carried over</span>}
                      <span className="source-link"><Icon name="book" size={14}/> {item.refs.length} {item.refs.length === 1 ? 'source' : 'sources'}</span>
                    </div>
                  </div>
                  <Icon name="caret" size={16}/>
                </button>)}</div>
              </section>
            })}
            {!items.some(item => filter === 'all' || item.priority === filter) && <p className="notice">No items to show for this selection.</p>}
          </div>
  )
}
