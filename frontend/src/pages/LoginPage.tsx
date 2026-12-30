import { useState, type FormEvent } from 'react'
import { Icon } from '../components/common/Icon.js'
import { loginManager, type Manager } from '../features/auth/services/manager-api.js'

export function LoginPage({ reviewerEmail, onLogin }: { reviewerEmail?: string; onLogin: (manager: Manager) => void }) {
  const [manual, setManual] = useState(false)
  const reviewer = Boolean(reviewerEmail && !manual)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await loginManager(reviewer ? { reviewer: true } : {
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      })
      onLogin(result.manager)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="signin"><div className="logo"><Icon name="sun" size={30}/><b>Vouch</b></div>
    <h1>Sign in</h1><p>{reviewer ? 'Your reviewer account is ready.' : 'Manage follow-ups and saved handovers.'}</p>
    <form key={reviewer ? 'reviewer' : 'manual'} onSubmit={submit}>
      <label>Email<input name="email" type="email" required maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false}
        readOnly={reviewer} defaultValue={reviewer ? reviewerEmail : ''}/></label>
      <label>Password<input name="password" type="password" required={!reviewer} readOnly={reviewer}
        autoComplete={reviewer ? 'off' : 'current-password'} placeholder={reviewer ? '••••••••••••' : undefined}/></label>
      {error && <div className="failure notice" role="alert">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
    {reviewerEmail && <button className="switch-account" disabled={busy} onClick={() => {
      setManual(!manual)
      setError('')
    }}>{reviewer ? 'Use another account' : 'Use reviewer account'}</button>}
  </main>
}
