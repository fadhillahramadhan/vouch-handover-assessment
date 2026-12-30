import { useEffect, type ReactNode } from 'react'
import type { Item, Report } from '../../../../../shared/handover.js'
import { Icon } from '../../../components/common/Icon.js'
import { displayDate, sourceLabel } from '../../../utils/date.js'
import { stateLabels } from '../labels.js'

export function SourcePanel({ item, report, mobileOpen, close, timezone, children }: {
  item: Item; report: Report; mobileOpen: boolean; close: () => void; timezone?: string
  children?: ReactNode
}) {
  useEffect(() => {
    if (!mobileOpen) return
    const keydown = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [mobileOpen, close])
  return <aside className={'evidence' + (mobileOpen ? ' opened' : '')} aria-label="Source history">
    <div className="evidence-head"><Icon name="book" size={21}/><h2>Source history</h2><button autoFocus={mobileOpen} className="close-sources" onClick={close} aria-label="Back to report"><Icon name="close"/></button></div>
    <div className="evidence-body">
      <p className="context">{item.room ? 'Room ' + item.room + ' · ' : ''}{children ? 'Handover ' + displayDate(report.morningDate) : stateLabels[item.state]}</p><h3>{item.text}</h3>
      {children}
      <ol className="timeline">{item.refs.map(ref => {
        const source = report.sources[ref]
        return <li key={ref}><span className="dot"><Icon name="file" size={15}/></span>
          <strong>{sourceLabel(source.shiftMorning, source.timestamp, timezone)}</strong>
          <small>{source.kind === 'prose' ? 'Staff note' : 'Front desk log'} · {ref}</small>
          <blockquote>{source.text}</blockquote>
        </li>
      })}</ol>
    </div>
  </aside>
}
