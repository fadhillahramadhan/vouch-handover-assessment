export async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined)
    throw new Error(detail?.error || 'Unable to load the handover.')
  }
  return response.json()
}
