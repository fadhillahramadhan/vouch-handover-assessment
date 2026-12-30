import { useEffect, useState } from 'react'
import type { FollowUp, FollowUps } from '../../../../../shared/actions.js'
import type { Report, Item } from '../../../../../shared/handover.js'
import { ReportList } from '../../handover/components/ReportList.js'
import { SourcePanel } from '../../handover/components/SourcePanel.js'
import type { Filter } from '../../handover/labels.js'
import { fetchFollowUps } from '../services/actions-api.js'
import { FollowUpPanel } from './FollowUpPanel.js'
import { BoardFilters } from './BoardFilters.js'
import { ResolutionList } from './ResolutionList.js'
import { boardItems, stageNames, type Stage } from '../board.js'

export function ManagerBoard({ report, timezone, readOnly }: { report: Report; timezone?: string; readOnly: boolean }) {
  const [entries, setEntries] = useState<FollowUps>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [stage, setStage] = useState<Stage>('all')
  const [history, setHistory] = useState(false)
  const [priority, setPriority] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [selectedRef, setSelectedRef] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [message, setMessage] = useState('')
  const { morningDate } = report

  useEffect(() => {
    const abort = new AbortController()
    fetchFollowUps(morningDate, abort.signal).then(result => {
      if (abort.signal.aborted) return
      if (report.items.some(item => !result[item.refs[0]])) throw new Error('This handover changed. Reload the page.')
      setEntries(result)
    }).catch(err => { if (!abort.signal.aborted) setError(err.message) })
    return () => abort.abort()
  }, [report, morningDate, attempt])

  function refresh() {
    setError('')
    setEntries(undefined)
    setAttempt(n => n + 1)
  }
  if (error) return <div role="alert" className="notice failure">{error}<button onClick={refresh}>Retry</button></div>
  if (!entries) return <p role="status" className="notice">Loading manager updates…</p>

  const byStage = boardItems(report, entries, history, query, priority)
  const items = byStage(history ? 'all' : stage)
  const active = history ? [] : items.filter(item => entries[item.refs[0]].status !== 'resolved')
  const resolved = history ? items : items.filter(item => entries[item.refs[0]].status === 'resolved')
  const selected = items.find(item => item.refs[0] === selectedRef) ?? active[0] ?? resolved[0]
  const ref = selected?.refs[0]
  const current = ref && entries[ref]
  const filtering = query.trim() !== '' || priority !== 'all'

  function select(item?: Item) {
    setSelectedRef(item?.refs[0] ?? '')
    setMobileOpen(Boolean(item))
    setMessage('')
  }
  function reset() {
    setQuery('')
    setPriority('all')
    setStage('all')
    select()
  }
  function updated(entry: FollowUp) {
    setEntries(prev => ({ ...prev, [ref]: entry }))
    setStage(entry.status)
    setHistory(false)
    setSelectedRef(ref)
    setMessage(selected.text + ' — ' + stageNames[entry.status])
    if (entry.status === 'resolved' || entry.status === 'reopened') setMobileOpen(false)
  }

  return <>
    <BoardFilters query={query} stage={stage} priority={priority} history={history} count={key => byStage(key).length}
      onStage={key => { setStage(key); select() }}
      onPriority={value => { setPriority(value); select() }}
      onSearch={value => { setQuery(value); select() }}
      toggleHistory={() => { setHistory(!history); reset() }}/>
    {message && <p className="action-success" role="status">{message}</p>}
    {!items.length ? <div className="notice" role="status">
      {filtering ? 'No matching issues in this view.' : history ? 'No resolutions recorded through this morning.' :
        stage === 'all' ? 'No items in this handover.' : 'No items with status “' + stageNames[stage] + '” for this morning.'}
      {(filtering || stage !== 'all') && <button onClick={reset}>Clear filters</button>}
    </div> : <div className="columns">
      <div>
        {active.length > 0 && <ReportList items={active} filter="all" followUps={entries} timezone={timezone} readOnly={readOnly}
          activeIndex={active.indexOf(selected)} selectItem={i => select(active[i])}/>}
        {resolved.length > 0 && <ResolutionList items={resolved} entries={entries} selected={selected}
          select={select} history={history} morningDate={morningDate} timezone={timezone}/>}
      </div>
      {selected && current && <SourcePanel key={ref} item={selected} report={current.archived ? { ...report, sources: current.archived.sources } : report}
        timezone={timezone} mobileOpen={mobileOpen} close={() => setMobileOpen(false)}>
        <FollowUpPanel key={current.history[0]?.id ?? ref} entry={current} sourceRef={ref} morningDate={morningDate}
          timezone={timezone} showHistory={history} readOnly={readOnly} refresh={refresh} onSaved={updated}/>
      </SourcePanel>}
    </div>}
  </>
}
