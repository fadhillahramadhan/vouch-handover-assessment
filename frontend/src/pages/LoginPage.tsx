import { useState, type FormEvent } from 'react'
import { Icon } from '../components/common/Icon.js'
import { loginManager, type Manager } from '../features/auth/services/manager-api.js'

export function LoginPage({ cancel, onLogin }: { cancel: () => void; onLogin: (manager: Manager) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await loginManager(Object.fromEntries(form))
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
