import { useEffect, useState } from 'react'
import type { DemoFeed, Report } from '../../../../../shared/handover.js'
import { fetchDemoFeed, fetchHandover } from '../services/handover-api.js'

export function useHandover(date: string) {
  const [demo, setDemo] = useState<DemoFeed & { mornings: string[] }>()
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function refresh() {
      setLoading(true)
      setReport(undefined)
      setError('')
      try {
        const feed = await fetchDemoFeed(signal)
        if (signal.aborted) return
        setDemo(feed)
        const morning = date || feed.mornings.at(-1)
        if (!morning || !feed.mornings.includes(morning)) throw new Error('No completed shift log for this morning.')
        const next = await fetchHandover(feed, morning, signal)
        if (!signal.aborted) setReport(next)
      } catch (err) {
        if (!signal.aborted) setError(err instanceof Error ? err.message : 'The request failed.')
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void refresh()
    return () => controller.abort()
  }, [date, attempt])

  return { demo, report, error, loading, retry: () => setAttempt(n => n + 1) }
}
