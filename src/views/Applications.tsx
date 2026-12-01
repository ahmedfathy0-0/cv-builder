import { useState } from 'react'
import { STATUSES, type Application, type Status } from '../../shared/types.ts'
import { api } from '../api'
import { useStudio } from '../studio'

const NAMES: Record<Status, string> = { saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', closed: 'Closed' }

function Card({ job }: { job: Application }) {
  const { workspace, run, switchVersion, setView } = useStudio()
  const [open, setOpen] = useState(false)
  const [notes, setNotes] = useState(job.notes)
  const version = workspace.versions.find((item) => item.id === job.versionId)
  const change = (body: Partial<Application>, done?: string) => run(() => api(`/applications/${job.id}`, 'PUT', body), done)

  return (
    <li className="job">
      <b>{job.company || 'No company'}</b>
      <span>{job.role}</span>
      <span className="muted">{job.date}{version && `, ${version.name}`}</span>
      <div className="job-row">
        <select aria-label={`Status of ${job.company}`} value={job.status} onChange={(event) => void change({ status: event.target.value as Status })}>
          {STATUSES.map((status) => <option key={status} value={status}>{NAMES[status]}</option>)}
        </select>
        <button className="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button>
      </div>
      {open && (
        <div className="job-more">
          {job.link && <a href={job.link} target="_blank" rel="noreferrer">Open the post</a>}
          <label>Date <input type="date" value={job.date} onChange={(event) => void change({ date: event.target.value })} /></label>
          <label>CV <select value={job.versionId ?? ''} onChange={(event) => void change({ versionId: event.target.value || null })}><option value="">None</option>{workspace.versions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Notes <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => notes !== job.notes && void change({ notes }, 'Notes saved.')} /></label>
          <div className="row-start">
            {version && <button className="ghost" onClick={() => { void switchVersion(version.id); setView('content') }}>Open this CV</button>}
            <button className="ghost" onClick={() => void run(() => api(`/applications/${job.id}`, 'DELETE'), 'Application deleted.', () => api('/applications', 'POST', job))}>Delete</button>
          </div>
        </div>
      )}
    </li>
  )
}

export function Applications() {
  const { workspace, version, run } = useStudio()
  const empty = { company: '', role: '', link: '' }
  const [form, setForm] = useState(empty)

  async function add(event: React.SyntheticEvent) {
    event.preventDefault()
    if (!form.company.trim() && !form.role.trim()) return
    if (await run(() => api('/applications', 'POST', { ...form, versionId: version.id }), 'Application added.')) setForm(empty)
  }

  return (
    <>
      <div className="head"><h1>Applications</h1></div>
      <form className="add-job" onSubmit={(event) => void add(event)}>
        <div className="field"><label htmlFor="company">Company</label><input id="company" value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} /></div>
        <div className="field"><label htmlFor="role">Role</label><input id="role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} /></div>
        <div className="field"><label htmlFor="link">Link</label><input id="link" type="url" placeholder="https://…" value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} /></div>
        <button className="button">Add application</button>
      </form>
      {workspace.applications.length === 0 && <p className="notice">Nothing tracked yet. Add a job here, or from Job match.</p>}
      <div className="board">
        {STATUSES.map((status) => {
          const jobs = workspace.applications.filter((job) => job.status === status)
          return (
            <section key={status} className={`lane ${status}`} aria-label={NAMES[status]}>
              <h2>{NAMES[status]} <span className="count">{jobs.length}</span></h2>
              <ul>{jobs.map((job) => <Card key={job.id} job={job} />)}</ul>
            </section>
          )
        })}
      </div>
    </>
  )
}
