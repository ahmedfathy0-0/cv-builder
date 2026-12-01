import { useEffect, useState } from 'react'
import { api, download } from '../api'
import { useStudio } from '../studio'

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function DataView() {
  const { data, run, toast } = useStudio()
  const [backups, setBackups] = useState<{ id: string; date: string }[]>([])
  const load = () => api<{ id: string; date: string }[]>('/backups').then(setBackups).catch(() => {})
  useEffect(() => void load(), [])

  async function importFile(file: File | undefined) {
    if (!file) return
    let parsed: unknown
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      return toast('That file isn’t valid JSON.', 'error')
    }
    if (!window.confirm('Replace all your CV data with this file? A backup is kept.')) return
    await run(() => api('/import', 'POST', parsed), 'Imported.', () => api('/import', 'POST', data))
    await load()
  }

  return (
    <>
      <div className="head"><h1>Data</h1></div>
      <section className="group">
        <h2>Move your data</h2>
        <p className="muted">One file with all your entries. Versions and applications stay on this computer.</p>
        <div className="row-start">
          <button className="button" onClick={() => download(`cv-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json')}>Export data</button>
          <label className="ghost file">Import data<input type="file" accept="application/json,.json" onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = '' }} /></label>
        </div>
      </section>
      <section className="group">
        <h2>Backups</h2>
        <p className="muted">Made before every change. The last 40 are kept.</p>
        {backups.length === 0 && <p>No changes yet.</p>}
        <ul className="plain">
          {backups.map((backup) => (
            <li key={backup.id}><span>{DATE.format(new Date(backup.date))}</span><button className="ghost" aria-label={`Restore ${DATE.format(new Date(backup.date))}`} onClick={() => void run(() => api(`/backups/${backup.id}/restore`, 'POST'), 'Restored.', () => api('/import', 'POST', data)).then(load)}>Restore</button></li>
          ))}
        </ul>
      </section>
    </>
  )
}
