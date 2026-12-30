import { useEffect, useState } from 'react'
import { fetchManager, logoutManager, type Manager } from '../services/manager-api.js'

export function useManager() {
  const [manager, setManager] = useState<Manager>()
  useEffect(() => {
    const abort = new AbortController()
    fetchManager(abort.signal)
      .then(data => { if (!abort.signal.aborted) setManager(data.manager) })
      .catch(() => {})
    return () => abort.abort()
  }, [])
  async function signOut() {
    await logoutManager()
    setManager(undefined)
  }
  return { manager, setManager, signOut }
}
