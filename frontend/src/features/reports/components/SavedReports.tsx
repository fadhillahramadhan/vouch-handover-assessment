import { useEffect, useState } from 'react'
import type { Report } from '../../../../../shared/handover.js'
import { Icon } from '../../../components/common/Icon.js'
import { displayDate } from '../../../utils/date.js'
import { fetchSavedReports, fetchSavedReport, saveHandover, type SavedReport } from '../services/reports-api.js'

export function SavedReports({ report, readOnly }: { report: Report; readOnly: boolean }) {
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<SavedReport>()
  const [busy, setBusy] = useState(true)
  const [snapshot, setSnapshot] = useState<Report>()
  const { morningDate } = report

  useEffect(() => {
    const abort = new AbortController()
    fetchSavedReports(abort.signal).then(list => {
      if (!abort.signal.aborted) setSaved(list.find(entry => entry.morningDate === morningDate))
    }).catch(err => {
      if (!abort.signal.aborted) setError(err.message)
    }).finally(() => { if (!abort.signal.aborted) setBusy(false) })
    return () => abort.abort()
  }, [morningDate])

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (!saved) setSaved(await saveHandover(morningDate))
      else setSnapshot(snapshot ? undefined : await fetchSavedReport(saved.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access the report.')
    } finally {
      setBusy(false)
    }
  }

  if (readOnly && !saved) return error ? <p role="alert">{error}</p> : null
  return <section className="saved">
    <div className="snapshot-head">
      <div>
        <h2>Original handover · {displayDate(morningDate)}, 07:00</h2>
        <p>{saved ? 'Copy saved with the original source notes.' : 'Save a copy of the shift report and original notes.'} {!readOnly && 'Status changes are saved automatically.'}</p>
      </div>
      <button onClick={toggle} disabled={busy} aria-expanded={saved ? Boolean(snapshot) : undefined}>
        <Icon name={saved ? 'book' : 'file'}/>
        {busy ? 'Please wait…' : !saved ? 'Save original report' : snapshot ? 'Close saved report' : 'View saved report'}
      </button>
    </div>
    {error && <p className="notice failure" role="alert">{error}</p>}
    {snapshot && <div className="snapshot">
      {snapshot.items.map(item => <details key={item.refs[0]}>
        <summary>{item.room && <strong>Room {item.room} · </strong>}{item.text}</summary>
        {item.refs.map(ref => <blockquote key={ref}>{snapshot.sources[ref].text}</blockquote>)}
      </details>)}
    </div>}
  </section>
}
