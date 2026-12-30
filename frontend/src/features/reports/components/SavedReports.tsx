import { useEffect, useState } from 'react'
import type { Report } from '../../../../../shared/handover.js'
import { displayDate } from '../../../utils/date.js'
import { fetchSavedReports, fetchSavedReport, saveHandover, type SavedReport } from '../services/reports-api.js'

export function SavedReports({ report }: { report: Report }) {
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState<SavedReport[]>([])
  const [busy, setBusy] = useState(false)
  const [snapshot, setSnapshot] = useState<Report>()
  useEffect(() => {
    const abort = new AbortController()
    fetchSavedReports(abort.signal).then(setSaved)
      .catch(err => { if (!abort.signal.aborted) setMessage(err.message) })
    return () => abort.abort()
  }, [])
  async function save() {
    setBusy(true)
    try {
      const entry = await saveHandover(report.morningDate)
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
        setSnapshot(await fetchSavedReport(entry.id))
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
