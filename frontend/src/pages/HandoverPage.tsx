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

export function HandoverPage({ manager, signOut }: { manager?: Manager; signOut: () => Promise<void> }) {
  const [date, setDate] = useState('2026-05-30')
  const [filter, setFilter] = useState<Filter>('all')
  const [selection, setSelection] = useState(0)
  const [showSources, setShowSources] = useState(false)
  const { demo, report, error, loading, retry } = useHandover(date)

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
      <MorningPicker date={date} timezone={demo?.hotel.timezone} changeMorning={changeMorning}/>
      <PriorityTabs items={items} filter={filter} changeFilter={key => { setFilter(key); setShowSources(false) }}/>
      {loading && <div className="notice" role="status">Loading the morning handover…</div>}
      {error && <div className="notice failure" role="alert"><b>{error}</b><button onClick={retry}>Retry</button></div>}
      {report && <>
        {report.warnings.length > 0 && <details className="warnings">
          <summary><Icon name="alert"/> {report.warnings.length} {report.warnings.length === 1 ? 'item' : 'items'} to verify in the source notes</summary>
          <ul>{report.warnings.map(message => <li key={message}>{message}</li>)}</ul>
        </details>}
        <div className="columns">
          <ReportList items={items} filter={filter} activeIndex={activeIndex} selectItem={index => { setSelection(index); setShowSources(true) }}/>
          {selected && <SourcePanel item={selected} report={report} mobileOpen={showSources} close={() => setShowSources(false)} timezone={demo?.hotel.timezone} />}
        </div>
        {manager && <SavedReports report={report}/>}
      </>}
    </main>
  </>
}
