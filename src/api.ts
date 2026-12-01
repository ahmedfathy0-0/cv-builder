export class ApiError extends Error {}
export class OfflineError extends ApiError {}

/** Calls the backend and turns every failure into a message a person can read. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new OfflineError('The backend isn’t running.')
  }
  const value = await response.json().catch(() => null)
  // The dev proxy answers 5xx with no JSON when the backend is down.
  if (!response.ok && !value?.error) throw new OfflineError('The backend isn’t running.')
  if (!response.ok) throw new ApiError(value.error)
  return value as T
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
