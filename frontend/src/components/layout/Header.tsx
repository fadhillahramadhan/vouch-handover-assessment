import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon.js'
import type { Manager } from '../../features/auth/services/manager-api.js'

export function Header({ hotelName, manager, signOut }: {
  hotelName?: string
  manager?: Manager
  signOut: () => Promise<void>
}) {
  const [error, setError] = useState('')
  return <header className="top">
    <div className="container bar">
      <div className="logo"><Icon name="sun" size={30}/><b>Vouch</b></div>
      <span className="divider"></span>
      <span className="hotel"><Icon name="building"/>{hotelName || 'Hotel handover'}</span>
      <div className="account">
        {manager ? <>
          <b>{manager.name}</b>
          <button onClick={async () => {
            setError('')
            try { await signOut() } catch { setError('Could not sign out. Try again.') }
          }}>Sign out</button>
        </> : <Link to="/login">Manager sign in</Link>}
      </div>
    </div>
    {error && <p className="container failure notice" role="alert">{error}</p>}
  </header>
}
