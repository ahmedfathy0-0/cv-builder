import { useState } from 'react'
import { applyFix, type Issue, type Severity } from '../../shared/analysis.ts'
import { LISTS, type ListName, type ResumeData } from '../../shared/types.ts'
import { api } from '../api'
import { Score } from '../components/Score'
import { useStudio } from '../studio'

const GROUPS: { severity: Severity; title: string }[] = [
  { severity: 'fix', title: 'Fix these' },
  { severity: 'improve', title: 'Make these stronger' },
  { severity: 'tip', title: 'Ideas' },
]

/** Marks what changes between two texts: the shared start and end stay plain. */
function Change({ before, after }: { before: string; after: string }) {
  const a = before.split(/(\s+)/)
  const b = after.split(/(\s+)/)
  let start = 0
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
  let end = 0
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const lead = a.slice(Math.max(0, start - 8), start).join('')
  const tail = a.slice(a.length - end, a.length - end + 8).join('')
  return <p className="change">{start > 8 && '…'}{lead}<del>{a.slice(start, a.length - end).join('')}</del> <ins>{b.slice(start, b.length - end).join('')}</ins>{tail}{end > 8 && '…'}</p>
}

/** The backend call that stores the part of the data an issue touches. */
function store(data: ResumeData, issue: Issue): Promise<unknown> {
  const [section, index] = issue.path!
  if ((LISTS as readonly unknown[]).includes(section)) {
    const entry = (data[section as ListName] as { id: string }[])[Number(index)]!
    return api(`/data/${section}/${entry.id}`, 'PUT', entry)
  }
  return api(`/data/${section}`, 'PUT', data[section as 'personalInfo' | 'education'])
}

const textAt = (data: ResumeData, issue: Issue) => String(issue.path?.reduce<unknown>((value, key) => (value as Record<string | number, unknown>)?.[key], data) ?? '')

export function Suggestions() {
  const { data, selection, analysis, run, edit } = useStudio()
  const [links, setLinks] = useState<{ where: string; url: string; ok: boolean; note: string }[] | null>(null)
  const [checking, setChecking] = useState(false)
  const fixable = analysis.issues.filter((issue) => issue.replacement !== undefined)

  const apply = (issue: Issue) => run(() => store(applyFix(data, issue), issue), 'Fixed.', () => store(data, issue))

  async function applyAll() {
    // One issue per text: a second fix of the same text is found again after the reload.
    const seen = new Set<string>()
    const batch = fixable.filter((issue) => { const key = issue.path!.join('.'); return seen.has(key) ? false : Boolean(seen.add(key)) })
    const fixed = batch.reduce(applyFix, data)
    await run(async () => { for (const issue of batch) await store(fixed, issue) }, `${batch.length} fixed.`, async () => { for (const issue of batch) await store(data, issue) })
  }

  function open(issue: Issue) {
    const [section, index] = issue.path ?? []
    if (section === 'personalInfo' || section === 'education') return edit({ list: section })
    if ((LISTS as readonly unknown[]).includes(section)) return edit({ list: section as ListName, id: (data[section as ListName] as { id: string }[])[Number(index)]!.id })
    const project = data.projects.find((item) => item.name === issue.where)
    if (project) return edit({ list: 'projects', id: project.id })
    const experience = data.experiences.find((item) => item.company === issue.where && selection.experienceIds.includes(item.id))
    if (experience) return edit({ list: 'experiences', id: experience.id })
    if (issue.rule === 'missing-skills' && selection.skillsId) edit({ list: 'skills', id: selection.skillsId })
  }
  const opens = (issue: Issue) => issue.path || issue.rule === 'missing-skills' || data.projects.some((p) => p.name === issue.where) || data.experiences.some((e) => e.company === issue.where)

  async function check() {
    setChecking(true)
    await run(async () => setLinks(await api('/links/check', 'POST')))
    setChecking(false)
  }

  return (
    <>
      <div className="head"><h1>Suggestions</h1>{fixable.length > 1 && <button className="button" onClick={() => void applyAll()}>Apply {fixable.length} fixes</button>}</div>
      <div className="score-card">
        <Score value={analysis.score} large />
        <div>
          <h2>{analysis.score >= 85 ? 'Strong' : analysis.score >= 65 ? 'Good, with room to improve' : 'Needs work'}</h2>
          <p className="muted">Checks spelling, wording, length, dates, links and skills in this version. It’s a guide, not a hiring rule.</p>
        </div>
      </div>
      {analysis.issues.length === 0 && <p className="notice">Nothing to improve here. Try matching it to a job.</p>}
      {GROUPS.map(({ severity, title }) => {
        const issues = analysis.issues.filter((issue) => issue.severity === severity)
        return issues.length > 0 && (
          <section key={severity} className={`issues ${severity}`}>
            <h2>{title} <span className="count">{issues.length}</span></h2>
            <ul>
              {issues.map((issue) => (
                <li key={issue.id}>
                  <div>
                    <b>{issue.title}</b> <span className="muted">{issue.where}</span>
                    <p>{issue.detail}</p>
                    {issue.replacement !== undefined && <Change before={textAt(data, issue)} after={issue.replacement} />}
                  </div>
                  <span className="entry-actions">
                    {issue.replacement !== undefined && <button className="button small" onClick={() => void apply(issue)}>Apply fix</button>}
                    {opens(issue) && <button className="ghost" onClick={() => open(issue)}>Edit</button>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <section className="issues">
        <div className="head"><h2>Links</h2><button className="ghost" disabled={checking} onClick={() => void check()}>{checking ? 'Checking…' : 'Check all links'}</button></div>
        <p className="muted">Opens each link in your data to see if it still works.</p>
        {links && (
          <ul>
            {[...links].sort((a, b) => Number(a.ok) - Number(b.ok)).map((link) => (
              <li key={link.where + link.url} className={link.ok ? '' : 'bad'}>
                <div><b>{link.where}</b> <a href={link.url} target="_blank" rel="noreferrer" className="muted">{link.url}</a></div>
                <span className={link.ok ? 'pill good' : 'pill warn'}>{link.note}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
