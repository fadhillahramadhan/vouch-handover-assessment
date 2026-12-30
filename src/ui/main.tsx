import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import type { HandoverRequest, Item, Report } from '../server/contract.js'
import './style.css'

type Demo = Omit<HandoverRequest, 'morningDate'>
const priorityLabels = { act: 'Act now', pending: 'Pending', fyi: 'FYI' } as const
const stateLabels = {
  still_open: 'Still open', newly_resolved: 'Newly resolved',
  new_tonight: 'New tonight', resolved_earlier: 'Resolved earlier',
} as const
type Filter = 'all' | keyof typeof priorityLabels

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    sun: <><path d="M2 17h20M6 21h12M7 15a5 5 0 0 1 10 0M12 2v4M4 6l3 3m10 0 3-3M1 13l4 1m14 0 4-1"/></>,
    file: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/></>,
    moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>,
    book: <path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14"/>,
    caret: <path d="m9 5 7 7-7 7"/>,
    back: <path d="m15 5-7 7 7 7"/>,
    alert: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5m0 4h.01"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    building: <path d="M3 21h18M5 21V9h6m0 12V3h8v18M8 12v1m0 4v1m6-11h2m-2 4h2m-2 4h2"/>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function previousDay(date: string, days = -1) {
  const day = new Date(date + 'T00:00:00Z')
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}
function displayDate(date: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
}
function sourceLabel(shiftMorning: string, timestamp?: string, hotelZone?: string) {
  if (!timestamp) return displayDate(previousDay(shiftMorning)) + ' – ' + displayDate(shiftMorning) + ', night shift'
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      timeZone: hotelZone,
    }).format(new Date(timestamp))
  } catch {
    return timestamp
  }
}

async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined)
    throw new Error(detail?.error || 'Unable to load the handover.')
  }
  return response.json()
}

function App() {
  const [date, setDate] = useState('2026-05-30')
  const [demo, setDemo] = useState<Demo>()
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [selection, setSelection] = useState(0)
  const [showSources, setShowSources] = useState(false)
  const [account, setAccount] = useState<Manager>()
  const [login, setLogin] = useState(false)

  useEffect(() => {
    const abort = new AbortController()
    async function refresh() {
      setLoading(true)
      setError('')
      setReport(undefined)
      setSelection(0)
      setShowSources(false)
      try {
        const input = await getJson<Demo>('/demo-input', { signal: abort.signal })
        if (abort.signal.aborted) return
        setDemo(input)
        const next = await getJson<Report>('/handover', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...input, morningDate: date }), signal: abort.signal,
        })
        if (!abort.signal.aborted) setReport(next)
      } catch (err) {
        if (!abort.signal.aborted) setError(err instanceof Error ? err.message : 'The request failed.')
      } finally {
        if (!abort.signal.aborted) setLoading(false)
      }
    }
    void refresh()
    return () => abort.abort()
  }, [date, attempt])

  useEffect(() => {
    const abort = new AbortController()
    getJson<{ manager?: Manager }>('/manager/session', { signal: abort.signal })
      .then(data => setAccount(data.manager)).catch(() => {})
    return () => abort.abort()
  }, [])

  const items = report?.items ?? []
  const firstInFilter = items.findIndex(item => item.priority === filter)
  const activeIndex = filter === 'all' || items[selection]?.priority === filter ? selection : firstInFilter
  const selected = items[activeIndex]
  const visiblePriorities = (Object.keys(priorityLabels) as (keyof typeof priorityLabels)[])
    .filter(key => filter === 'all' || filter === key)

  if (login) return <SignIn cancel={() => setLogin(false)} onLogin={manager => { setAccount(manager); setLogin(false) }} />

  return <>
    <header className="top"><div className="container bar">
      <div className="logo"><Icon name="sun" size={30}/> <b>Vouch</b></div>
      <span className="divider"></span>
      <span className="hotel"><Icon name="building"/>{demo?.hotel.name || 'Hotel handover'}</span>
      <div className="account">
        {account ? <><b>{account.name}</b><button onClick={async () => {
          await getJson('/manager/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          setAccount(undefined)
        }}>Sign out</button></> : <button onClick={() => setLogin(true)}>Manager sign in</button>}
      </div>
    </div></header>
    <main className="container">
      <div className="intro">
        <div><h1>Morning handover</h1><p><Icon name="moon" size={16}/> Night shift <span>·</span> {displayDate(previousDay(date))}, 23:00 – {displayDate(date)}, 07:00{demo ? ' ' + demo.hotel.timezone : ''}</p></div>
        <div className="date-picker">
          <button aria-label="Previous morning" onClick={() => setDate(previousDay(date))}><Icon name="back"/></button>
          <input aria-label="Handover morning" type="date" value={date} min="0002-01-01" max="9998-12-31" onChange={event => {
            if (event.currentTarget.value && event.currentTarget.validity.valid) setDate(event.currentTarget.value)
          }}/>
          <button aria-label="Next morning" onClick={() => setDate(previousDay(date, 1))}><Icon name="caret"/></button>
        </div>
      </div>
      <div className="tabs" aria-label="Filter priorities">
        {(['all', ...Object.keys(priorityLabels)] as Filter[]).map(key => <button key={key} aria-pressed={filter === key} onClick={() => { setFilter(key); setShowSources(false) }}>
          {key === 'all' ? 'All items' : priorityLabels[key]}
          <span className={'count ' + key}>{key === 'all' ? items.length : items.filter(item => item.priority === key).length}</span>
        </button>)}
      </div>
      {loading && <div className="notice" role="status">Loading the morning handover…</div>}
      {error && <div className="notice failure" role="alert"><b>{error}</b><button onClick={() => setAttempt(n => n + 1)}>Retry</button></div>}
      {report && <>
        {report.warnings.length > 0 && <details className="warnings">
          <summary><Icon name="alert"/> {report.warnings.length} {report.warnings.length === 1 ? 'item' : 'items'} to verify in the source notes</summary>
          <ul>{report.warnings.map(message => <li key={message}>{message}</li>)}</ul>
        </details>}
        <div className="columns">
          <div>
            {visiblePriorities.map(priority => {
              const group = items.map((item, index) => ({ item, index })).filter(({ item }) => item.priority === priority)
              if (!group.length) return null
              return <section className="group" key={priority}>
                <h2><span className={priority}><Icon name={priority === 'act' ? 'alert' : priority === 'pending' ? 'clock' : 'info'} size={21}/></span>
                  {priorityLabels[priority]}<span className={'count ' + priority}>{group.length}</span></h2>
                <div className="list">{group.map(({ item, index }) => <button
                  className={'item' + (activeIndex === index ? ' selected' : '')}
                  key={index} onClick={() => { setSelection(index); setShowSources(true) }}>
                  <div className="symbol"><Icon name="file"/></div>
                  <div className="item-text">
                    <b>{item.text}</b>
                    {item.detail && <p>{item.detail}</p>}
                    <div className="meta">
                      {item.room && <strong>Room {item.room}</strong>}
                      <span>{stateLabels[item.state]}</span>
                      <span className="source-link"><Icon name="book" size={14}/> {item.refs.length} {item.refs.length === 1 ? 'source' : 'sources'}</span>
                    </div>
                  </div>
                  <Icon name="caret" size={16}/>
                </button>)}</div>
              </section>
            })}
            {!items.some(item => filter === 'all' || item.priority === filter) && <p className="notice">No items to show for this selection.</p>}
          </div>
          {selected && <SourcePanel item={selected} report={report} mobileOpen={showSources} close={() => setShowSources(false)} timezone={demo?.hotel.timezone} />}
        </div>
        {account && <SavedReports report={report}/>}
      </>}
    </main>
  </>
}

function SourcePanel({ item, report, mobileOpen, close, timezone }: {
  item: Item; report: Report; mobileOpen: boolean; close: () => void; timezone?: string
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
      <p className="context">{item.room ? 'Room ' + item.room + ' · ' : ''}{stateLabels[item.state]}</p><h3>{item.text}</h3>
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

type Manager = { name: string }

function SignIn({ cancel, onLogin }: { cancel: () => void; onLogin: (manager: Manager) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await getJson<{ manager: Manager }>('/manager/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form)),
      })
      onLogin(result.manager)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="signin"><div className="logo"><Icon name="sun" size={30}/><b>Vouch</b></div>
    <h1>Manager sign in</h1><p>Access your hotel’s saved handovers.</p>
    <form onSubmit={submit}><label>Hotel code<input name="hotel" required defaultValue="lumen-sg"/></label>
      <label>User ID or email<input name="identifier" required autoComplete="username"/></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password"/></label>
      {error && <div className="failure notice" role="alert">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <button onClick={cancel}>View demo handover</button>
  </main>
}

function SavedReports({ report }: { report: Report }) {
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState<{ id: string; morningDate: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [snapshot, setSnapshot] = useState<Report>()
  useEffect(() => {
    const abort = new AbortController()
    getJson<typeof saved>('/manager/reports', { signal: abort.signal }).then(setSaved)
      .catch(err => { if (!abort.signal.aborted) setMessage(err.message) })
    return () => abort.abort()
  }, [])
  async function save() {
    setBusy(true)
    try {
      const entry = await getJson<(typeof saved)[number]>('/manager/reports', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ morningDate: report.morningDate }),
      })
      setSaved(list => [entry, ...list])
      setMessage('Saved the handover for ' + displayDate(entry.morningDate) + '.')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save the report.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="saved"><h2>Saved handovers</h2>
    <button className="primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save current handover'}</button>
    <p role="status">{message}</p>
    {saved.map(entry => <div key={entry.id}><button onClick={async () => {
      try {
        setSnapshot(await getJson<Report>('/manager/reports/' + entry.id))
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Could not open the saved report.')
      }
    }}>{entry.morningDate}</button></div>)}
    {snapshot && <details open><summary>Saved report for {snapshot.morningDate}</summary>
      {snapshot.items.map((item, index) => <details key={index}>
        <summary>{item.text}</summary>
        {item.refs.map(ref => <blockquote key={ref}>{snapshot.sources[ref].text}</blockquote>)}
      </details>)}
    </details>}
  </section>
}

createRoot(document.getElementById('root')!).render(<App />)
