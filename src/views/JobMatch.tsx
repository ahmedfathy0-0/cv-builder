import { useDeferredValue, useMemo, useState } from 'react'
import { matchJob } from '../../shared/match.ts'
import { api } from '../api'
import { useStudio } from '../studio'

const KEY = 'job-text'
const stored = () => {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function JobMatch() {
  const { data, selection, version, patch, createVersion, run, toast } = useStudio()
  const [text, setText] = useState(stored)
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const deferred = useDeferredValue(text)
  const match = useMemo(() => matchJob(data, selection, deferred), [data, selection, deferred])
  const missing = match.keywords.filter((keyword) => !keyword.covered)
  const covered = match.keywords.filter((keyword) => keyword.covered)
  const better = match.suggestedCoverage !== null && match.coverage !== null && match.suggestedCoverage > match.coverage
  const same = JSON.stringify(match.suggested) === JSON.stringify(selection)

  function write(value: string) {
    setText(value)
    try {
      localStorage.setItem(KEY, value)
    } catch {
      // Not remembered next time.
    }
  }

  function apply() {
    const before = { projectIds: selection.projectIds, summaryId: selection.summaryId, skillsId: selection.skillsId }
    const { projectIds, summaryId, skillsId } = match.suggested
    patch({ projectIds, summaryId, skillsId })
    toast('Selection updated.', 'ok', { label: 'Undo', run: () => patch(before) })
  }

  const name = [company.trim(), role.trim()].filter(Boolean).join(', ') || 'Tailored CV'

  return (
    <>
      <div className="head"><h1>Job match</h1></div>
      <div className="field wide">
        <label htmlFor="job">Job description</label>
        <textarea id="job" rows={9} placeholder="Paste the job post here…" value={text} onChange={(event) => write(event.target.value)} />
        <span className="hint">Stays on this computer. Looks for skills by name, so read the post too.</span>
      </div>
      {deferred.trim() && match.coverage === null && <p className="notice">No skills recognized in this text yet. Paste the requirements part of the post.</p>}
      {match.coverage !== null && (
        <>
          <div className="coverage">
            <div className="meter" role="img" aria-label={`${match.coverage}% of the skills are in this version`}><i style={{ width: `${match.coverage}%` }} /></div>
            <p><b>{match.coverage}%</b> of the {match.keywords.length} skills in the post are in “{version.name}”.</p>
          </div>
          {missing.length > 0 && (
            <section>
              <h2>Missing <span className="count">{missing.length}</span></h2>
              <div className="keywords">{missing.map((keyword) => <span key={keyword.name} className="keyword missing">{keyword.name}</span>)}</div>
              <p className="muted">Add one only if you really know it.</p>
            </section>
          )}
          {covered.length > 0 && (
            <section>
              <h2>Covered <span className="count">{covered.length}</span></h2>
              <div className="keywords">{covered.map((keyword) => <span key={keyword.name} className="keyword" title={`In: ${keyword.places.join(', ')}`}>{keyword.name}</span>)}</div>
            </section>
          )}
          <section className="suggested">
            <h2>Best projects for this job</h2>
            <ol>
              {match.projects.filter((project) => project.score > 0).slice(0, 6).map((project) => (
                <li key={project.id}><b>{project.name}</b>{project.included && <span className="pill good">In this version</span>}<span className="muted">{project.matched.join(', ')}</span></li>
              ))}
            </ol>
            <p>{better ? `The suggested selection would cover ${match.suggestedCoverage}%.` : 'The suggested selection doesn’t cover more skills than this version, but puts the closest projects first.'}</p>
            <div className="row-start">
              <button className="button" disabled={same} onClick={apply}>Use this selection</button>
            </div>
          </section>
          <section>
            <h2>Save for this job</h2>
            <div className="fields">
              <div className="field"><label htmlFor="job-company">Company</label><input id="job-company" value={company} onChange={(event) => setCompany(event.target.value)} /></div>
              <div className="field"><label htmlFor="job-role">Role</label><input id="job-role" value={role} onChange={(event) => setRole(event.target.value)} /></div>
            </div>
            <div className="row-start">
              <button className="ghost" onClick={() => void createVersion(name, match.suggested)}>Save as a new version</button>
              <button className="ghost" disabled={!company.trim() && !role.trim()} onClick={() => void run(() => api('/applications', 'POST', { company, role, jobText: text, versionId: version.id }), 'Added to applications.')}>Track this application</button>
            </div>
          </section>
        </>
      )}
    </>
  )
}
