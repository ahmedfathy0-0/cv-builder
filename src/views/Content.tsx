import { useState } from 'react'
import { SECTIONS, type ListName, type SectionName } from '../../shared/types.ts'
import { api } from '../api'
import { Sortable } from '../components/Sortable'
import { useStudio } from '../studio'

const NAMES: Record<SectionName, string> = { summary: 'Summary', education: 'Education', experience: 'Experience', projects: 'Projects', activities: 'Activities', skills: 'Skills' }
type Multi = 'experiences' | 'projects' | 'activities'
type Single = 'summaries' | 'skills'

interface Row { id: string; name: string; meta: string; tag?: string }

function EntryActions({ list, row }: { list: ListName; row: Row }) {
  const { data, edit, run } = useStudio()

  async function remove() {
    const items = data[list] as { id: string }[]
    const entry = items.find((item) => item.id === row.id)
    const order = items.map((item) => item.id)
    await run(() => api(`/data/${list}/${row.id}`, 'DELETE'), `“${row.name}” deleted.`, async () => {
      await api(`/data/${list}`, 'POST', entry)
      await api(`/data/${list}/order`, 'PUT', { ids: order })
    })
  }

  function duplicate() {
    const entry = (data[list] as { id: string }[]).find((item) => item.id === row.id)
    void run(() => api(`/data/${list}`, 'POST', { ...entry, id: undefined }), `“${row.name}” copied.`)
  }

  return (
    <span className="entry-actions">
      <button className="ghost" aria-label={`Edit ${row.name}`} onClick={() => edit({ list, id: row.id })}>Edit</button>
      <button className="ghost" aria-label={`Copy ${row.name}`} onClick={duplicate}>Copy</button>
      <button className="ghost" aria-label={`Delete ${row.name}`} onClick={() => void remove()}>Delete</button>
    </span>
  )
}

/** Entries you can include several of. Chosen ones come first and can be reordered. */
function MultiList({ list, rows, chosen, onChange }: { list: Multi; rows: Row[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  const [filter, setFilter] = useState('')
  const row = (id: string) => rows.find((item) => item.id === id)!
  const rest = rows.filter((item) => !chosen.includes(item.id) && `${item.name} ${item.meta} ${item.tag ?? ''}`.toLowerCase().includes(filter.toLowerCase()))
  const body = (item: Row) => (
    <>
      <label className="entry">
        <input type="checkbox" aria-label={`Include ${item.name}`} checked={chosen.includes(item.id)} onChange={(event) => onChange(event.target.checked ? [...chosen, item.id] : chosen.filter((id) => id !== item.id))} />
        <span><b>{item.name}</b><span className="muted">{item.meta}</span></span>
      </label>
      {item.tag && <span className={`tag ${item.tag}`}>{item.tag}</span>}
      <EntryActions list={list} row={item} />
    </>
  )
  return (
    <>
      <Sortable ids={chosen} labels={(id) => row(id).name} onOrder={onChange}>{(id) => body(row(id))}</Sortable>
      {rows.length > chosen.length && (
        <div className="not-included">
          <div className="not-included-head">
            <h4>Not in this version</h4>
            {rows.length - chosen.length > 5 && <input type="search" aria-label={`Filter ${list}`} placeholder="Filter…" value={filter} onChange={(event) => setFilter(event.target.value)} />}
          </div>
          <ul className="plain">{rest.map((item) => <li key={item.id}>{body(item)}</li>)}</ul>
          {rest.length === 0 && <p className="muted">Nothing matches.</p>}
        </div>
      )}
    </>
  )
}

function SingleList({ list, rows, chosen, onChange }: { list: Single; rows: Row[]; chosen: string | null; onChange: (id: string | null) => void }) {
  return (
    <ul className="plain">
      {rows.map((item) => (
        <li key={item.id} className={chosen === item.id ? 'picked' : ''}>
          <label className="entry">
            <input type="radio" name={list} aria-label={`Use ${item.name}`} checked={chosen === item.id} onChange={() => onChange(item.id)} />
            <span><b>{item.name}</b><span className="muted clamp">{item.meta}</span></span>
          </label>
          <EntryActions list={list} row={item} />
        </li>
      ))}
    </ul>
  )
}

export function Content() {
  const { data, selection, patch, edit } = useStudio()
  const [open, setOpen] = useState<SectionName | null>('projects')
  const hidden = SECTIONS.filter((section) => !selection.sectionOrder.includes(section))
  const dash = (text: string) => text.replace(/\s*--\s*/g, ' – ')

  const count: Record<SectionName, string> = {
    summary: data.summaries.find((item) => item.id === selection.summaryId)?.variant ?? 'None',
    education: data.education.university,
    experience: `${selection.experienceIds.length} of ${data.experiences.length}`,
    projects: `${selection.projectIds.length} of ${data.projects.length}`,
    activities: `${selection.activityIds.length} of ${data.activities.length}`,
    skills: data.skills.find((item) => item.id === selection.skillsId)?.label ?? 'None',
  }
  const lists: Partial<Record<SectionName, ListName>> = { summary: 'summaries', experience: 'experiences', projects: 'projects', activities: 'activities', skills: 'skills' }

  function body(section: SectionName) {
    switch (section) {
      case 'summary':
        return <SingleList list="summaries" rows={data.summaries.map((item) => ({ id: item.id, name: item.variant || 'Untitled', meta: item.content }))} chosen={selection.summaryId} onChange={(summaryId) => patch({ summaryId })} />
      case 'education':
        return <div className="plain-row"><span><b>{data.education.degree}</b><span className="muted">{data.education.startYear} – {data.education.endYear}, GPA {data.education.gpa}</span></span><button className="ghost" onClick={() => edit({ list: 'education' })}>Edit education</button></div>
      case 'experience':
        return <MultiList list="experiences" rows={data.experiences.map((item) => ({ id: item.id, name: item.role, meta: `${item.company}, ${dash(item.dates)}`, tag: item.variant || undefined }))} chosen={selection.experienceIds} onChange={(experienceIds) => patch({ experienceIds })} />
      case 'projects':
        return <MultiList list="projects" rows={data.projects.map((item) => ({ id: item.id, name: item.name, meta: [item.technologies, item.year].filter(Boolean).join(', '), tag: item.category }))} chosen={selection.projectIds} onChange={(projectIds) => patch({ projectIds })} />
      case 'activities':
        return <MultiList list="activities" rows={data.activities.map((item) => ({ id: item.id, name: item.organization, meta: `${item.role}, ${dash(item.dates)}` }))} chosen={selection.activityIds} onChange={(activityIds) => patch({ activityIds })} />
      case 'skills':
        return <SingleList list="skills" rows={data.skills.map((item) => ({ id: item.id, name: item.label, meta: item.categories.map((group) => group.label).join(', ') }))} chosen={selection.skillsId} onChange={(skillsId) => patch({ skillsId })} />
    }
  }

  return (
    <>
      <div className="head"><h1>Content</h1><button className="ghost" onClick={() => edit({ list: 'personalInfo' })}>Edit personal info</button></div>
      <p className="muted">Choose what goes in this version. Drag to change the order on the page.</p>
      <div className="sections">
        <Sortable ids={selection.sectionOrder} labels={(id) => NAMES[id as SectionName]} onOrder={(ids) => patch({ sectionOrder: ids as SectionName[] })}>
          {(id) => {
            const section = id as SectionName
            const list = lists[section]
            const shown = open === section
            return (
              <div className={shown ? 'section open' : 'section'}>
                <div className="section-top">
                  <button className="section-title" aria-expanded={shown} onClick={() => setOpen(shown ? null : section)}><b>{NAMES[section]}</b><span className="muted">{count[section]}</span></button>
                  {list && <button className="ghost" onClick={() => edit({ list, id: null })} aria-label={`Add to ${NAMES[section]}`}>Add</button>}
                  <button className="ghost" onClick={() => patch({ sectionOrder: selection.sectionOrder.filter((item) => item !== section) })} aria-label={`Hide ${NAMES[section]}`}>Hide</button>
                </div>
                {shown && <div className="section-body">{body(section)}</div>}
              </div>
            )
          }}
        </Sortable>
      </div>
      {hidden.length > 0 && (
        <div className="hidden-sections">
          <span className="muted">Hidden:</span>
          {hidden.map((section) => <button key={section} className="ghost" onClick={() => patch({ sectionOrder: [...selection.sectionOrder, section] })}>Show {NAMES[section].toLowerCase()}</button>)}
        </div>
      )}
    </>
  )
}
