import { useEffect, useState } from 'react'
import { fetchManager, logoutManager, type Manager } from '../services/manager-api.js'

export function useManager() {
  const [manager, setManager] = useState<Manager>()
  const [reviewerEmail, setReviewerEmail] = useState<string>()
  useEffect(() => {
    const abort = new AbortController()
    fetchManager(abort.signal)
      .then(data => {
        if (abort.signal.aborted) return
        if (data.manager) setManager(data.manager)
        setReviewerEmail(data.reviewerEmail)
      })
      .catch(() => {})
    return () => abort.abort()
  }, [])
  async function signOut() {
    await logoutManager()
    setManager(undefined)
  }
  return { manager, reviewerEmail, setManager, signOut }
}
