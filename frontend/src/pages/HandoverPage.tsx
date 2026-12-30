import { useState } from 'react'
import { Icon } from '../components/common/Icon.js'
import { Header } from '../components/layout/Header.js'
import type { Manager } from '../features/auth/services/manager-api.js'
import { MorningPicker } from '../features/handover/components/MorningPicker.js'
import { PriorityTabs } from '../features/handover/components/PriorityTabs.js'
import { ReportList } from '../features/handover/components/ReportList.js'
import { SourcePanel } from '../features/handover/components/SourcePanel.js'
import { useHandover } from '../features/handover/hooks/useHandover.js'
import type { Filter } from '../features/handover/labels.js'
import { SavedReports } from '../features/reports/components/SavedReports.js'
import { ManagerBoard } from '../features/actions/components/ManagerBoard.js'

export function HandoverPage({ manager, signOut }: { manager?: Manager; signOut: () => Promise<void> }) {
  const [date, setDate] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selection, setSelection] = useState(0)
  const [showSources, setShowSources] = useState(false)
  const { demo, report, error, loading, retry } = useHandover(date)
  const latest = demo?.mornings.at(-1)
  const readOnly = report?.morningDate !== latest

  function changeMorning(nextDate: string) {
    setDate(nextDate)
    setSelection(0)
    setShowSources(false)
  }

  const items = report?.items ?? []
  const firstInFilter = items.findIndex(item => item.priority === filter)
  const activeIndex = filter === 'all' || items[selection]?.priority === filter ? selection : firstInFilter
  const selected = items[activeIndex]

  return <>
    <Header hotelName={demo?.hotel.name} manager={manager} signOut={signOut} />
    <main className="container">
      <MorningPicker date={date || latest || ''} mornings={demo?.mornings ?? []} timezone={demo?.hotel.timezone} changeMorning={changeMorning}/>
      {!manager && <PriorityTabs items={items} filter={filter} changeFilter={key => { setFilter(key); setShowSources(false) }}/>}
      {loading && <div className="notice" role="status">Loading the morning handover…</div>}
      {error && <div className="notice failure" role="alert"><b>{error}</b><button onClick={retry}>Retry</button></div>}
      {report && <>
        {manager && readOnly && latest && <div className="archive-banner">
          <Icon name="history" size={21}/>
          <p><strong>Past handover · Read-only</strong> Unfinished items carry over automatically to the next shift.</p>
        </div>}
        {report.warnings.length > 0 && <details className="warnings">
          <summary><Icon name="alert"/> {report.warnings.length} {report.warnings.length === 1 ? 'source warning' : 'source warnings'} in the 07:00 report <Icon name="down" size={16}/></summary>
          <ul>{report.warnings.map(message => <li key={message}>{message}</li>)}</ul>
        </details>}
        {manager ? <ManagerBoard key={report.morningDate} report={report} readOnly={readOnly} timezone={demo?.hotel.timezone}/> : <div className="columns">
          <ReportList items={items} filter={filter} activeIndex={activeIndex} selectItem={index => { setSelection(index); setShowSources(true) }}/>
          {selected && <SourcePanel item={selected} report={report} mobileOpen={showSources} close={() => setShowSources(false)} timezone={demo?.hotel.timezone} />}
        </div>}
        {manager && <SavedReports key={'snapshot-' + report.morningDate} report={report} readOnly={readOnly}/>}
      </>}
    </main>
  </>
}
