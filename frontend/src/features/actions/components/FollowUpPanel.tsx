import { useState } from 'react'
import { allowedActions, needsNote, type ActionType, type FollowUp } from '../../../../../shared/actions.js'
import { sourceLabel, displayDate } from '../../../utils/date.js'
import { actionLabels, statusLabels } from '../labels.js'
import { recordAction } from '../services/actions-api.js'

interface Props {
  entry: FollowUp
  morningDate: string
  sourceRef: string
  timezone?: string
  onSaved: (entry: FollowUp) => void
  refresh: () => void
  showHistory: boolean
  readOnly: boolean
}

export function FollowUpPanel({ entry, morningDate, sourceRef, timezone, onSaved, refresh, showHistory, readOnly }: Props) {
  const [pending, setPending] = useState<ActionType>()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(status: ActionType) {
    setBusy(true)
    setError('')
    try {
      const result = await recordAction({
        sourceRef, morningDate, status, note: note.trim(), previousId: entry.history[0]?.id ?? null,
      })
      onSaved(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the update.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="follow-up" aria-label="Manager follow-up">
    <div className="follow-up-head"><b>{readOnly ? 'Status on ' + displayDate(morningDate) + ' · Read-only' : 'Manager follow-up'}</b>
      <span className={'status-pill ' + entry.status}>{statusLabels[entry.status]}</span>
    </div>
    {!readOnly && (pending ? <form onSubmit={event => {
      event.preventDefault()
      if (note.trim()) void save(pending)
    }}>
      <label>{pending === 'resolved' ? 'Resolution note' : 'Reason for reopening'}
        <textarea autoFocus required maxLength={1000} rows={3} value={note} disabled={busy}
          placeholder={pending === 'resolved' ? 'What was done and how did you verify it?' : 'What needs attention again?'}
          onChange={event => setNote(event.target.value)}/>
      </label>
      <div className="action-buttons">
        <button className={'action-' + pending} disabled={busy || !note.trim()}>{busy ? 'Saving…' : pending === 'resolved' ? 'Confirm resolution' : 'Confirm reopen'}</button>
        <button type="button" disabled={busy} onClick={() => { setPending(undefined); setNote(''); setError('') }}>Cancel</button>
      </div>
    </form> : <div className="action-buttons">
      {allowedActions(entry.status).map(status => <button key={status} className={'action-' + status}
        disabled={busy} onClick={() => needsNote(status) ? setPending(status) : void save(status)}>{actionLabels[status]}</button>)}
    </div>)}
    {error && <div role="alert" className="notice failure">{error} <button onClick={refresh}>Refresh</button></div>}
    {(entry.history.length > 0 || entry.sourceResolvedOn) &&
      <details open={showHistory || entry.history.length > 0}>
        <summary>Action history</summary>
        {entry.history.map(action => <div key={action.id} className="action-entry">
          <strong>{statusLabels[action.status]}</strong> · {action.author}
          <small>Handover {displayDate(action.morningDate)} · Logged <time dateTime={action.createdAt}>
            {sourceLabel(action.morningDate, action.createdAt, timezone)} {timezone}
          </time></small>
          {action.note && <p>{action.note}</p>}
        </div>)}
        {entry.sourceResolvedOn && <div className="action-entry">Resolved in the front desk log · {displayDate(entry.sourceResolvedOn)}</div>}
      </details>}
  </section>
}
