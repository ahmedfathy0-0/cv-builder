import { useState } from 'react'
import { LISTS, type ListName } from '../../shared/types.ts'
import { api } from '../api'
import { useStudio, type Editing } from '../studio'
import { Modal } from './Modal'

type Value = string | null | undefined | { title: string; description: string }[] | { label: string; items: string }[]
type Draft = Record<string, Value>
interface Field { key: string; label: string; kind?: 'area' | 'points' | 'groups' | 'category'; hint?: string; wide?: boolean }

const FIELDS: Record<ListName | 'personalInfo' | 'education', { noun: string; fields: Field[] }> = {
  personalInfo: { noun: 'personal info', fields: [{ key: 'name', label: 'Name' }, { key: 'title', label: 'Title' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' }, { key: 'linkedin', label: 'LinkedIn link', wide: true }, { key: 'github', label: 'GitHub link', wide: true }, { key: 'portfolio', label: 'Portfolio link', wide: true }, { key: 'address', label: 'Location', hint: 'City and country are enough.', wide: true }] },
  education: { noun: 'education', fields: [{ key: 'university', label: 'University', wide: true }, { key: 'degree', label: 'Degree', wide: true }, { key: 'location', label: 'Location' }, { key: 'gpa', label: 'GPA' }, { key: 'startYear', label: 'Start year' }, { key: 'endYear', label: 'End year' }] },
  summaries: { noun: 'summary', fields: [{ key: 'variant', label: 'Name', hint: 'Only you see this.', wide: true }, { key: 'content', label: 'Text', kind: 'area', wide: true }] },
  experiences: { noun: 'experience', fields: [{ key: 'company', label: 'Company' }, { key: 'role', label: 'Role' }, { key: 'location', label: 'Location' }, { key: 'dates', label: 'Dates', hint: 'For example: June 2022 -- 2024' }, { key: 'variant', label: 'Focus', hint: 'Only you see this.' }, { key: 'items', label: 'Points', kind: 'points', wide: true }] },
  projects: { noun: 'project', fields: [{ key: 'name', label: 'Name', wide: true }, { key: 'technologies', label: 'Technologies', wide: true }, { key: 'year', label: 'Year' }, { key: 'category', label: 'Category', kind: 'category' }, { key: 'sourceCodeUrl', label: 'Code link', wide: true }, { key: 'previewUrl', label: 'Live link', wide: true }, { key: 'items', label: 'Points', kind: 'points', wide: true }] },
  activities: { noun: 'activity', fields: [{ key: 'organization', label: 'Organization' }, { key: 'role', label: 'Role' }, { key: 'location', label: 'Location' }, { key: 'dates', label: 'Dates' }, { key: 'items', label: 'Points', kind: 'points', wide: true }] },
  skills: { noun: 'skill set', fields: [{ key: 'label', label: 'Name', hint: 'Only you see this.' }, { key: 'variant', label: 'Focus', hint: 'Only you see this.' }, { key: 'categories', label: 'Groups', kind: 'groups', wide: true }] },
}

const isList = (name: string): name is ListName => (LISTS as readonly string[]).includes(name)

function blank(name: ListName): Draft {
  const draft: Draft = {}
  for (const field of FIELDS[name].fields) draft[field.key] = field.kind === 'points' ? [{ title: '', description: '' }] : field.kind === 'groups' ? [{ label: '', items: '' }] : ''
  if (name === 'projects') Object.assign(draft, { year: String(new Date().getFullYear()), category: 'web' })
  return draft
}

/** Edits rows of two text fields: CV points, or skill groups. */
function Rows({ label, rows, keys, names, onChange }: { label: string; rows: Record<string, string>[]; keys: [string, string]; names: [string, string]; onChange: (rows: Record<string, string>[]) => void }) {
  const set = (i: number, key: string, value: string) => onChange(rows.map((row, n) => (n === i ? { ...row, [key]: value } : row)))
  const swap = (i: number, to: number) => {
    const copy = [...rows]
    const [row] = copy.splice(i, 1)
    if (row) copy.splice(to, 0, row)
    onChange(copy)
  }
  return (
    <fieldset className="rows">
      <legend>{label}</legend>
      {rows.map((row, i) => (
        <div className="edit-row" key={i}>
          <div className="edit-row-head">
            <input aria-label={`${names[0]} ${i + 1}`} placeholder={names[0]} value={row[keys[0]]} onChange={(event) => set(i, keys[0], event.target.value)} />
            <button type="button" className="ghost" aria-label={`Move ${names[0]} ${i + 1} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}>↑</button>
            <button type="button" className="ghost" aria-label={`Move ${names[0]} ${i + 1} down`} disabled={i === rows.length - 1} onClick={() => swap(i, i + 1)}>↓</button>
            <button type="button" className="ghost" aria-label={`Remove ${names[0]} ${i + 1}`} onClick={() => onChange(rows.filter((_, n) => n !== i))}>✕</button>
          </div>
          <textarea aria-label={`${names[1]} ${i + 1}`} placeholder={names[1]} rows={keys[0] === 'title' ? 3 : 2} value={row[keys[1]]} onChange={(event) => set(i, keys[1], event.target.value)} />
          {keys[1] === 'description' && <span className={(row.description ?? '').length > 240 ? 'length over' : 'length'}>{(row.description ?? '').length} / 240</span>}
        </div>
      ))}
      <button type="button" className="ghost add" onClick={() => onChange([...rows, { [keys[0]]: '', [keys[1]]: '' }])}>Add {names[0].toLowerCase()}</button>
    </fieldset>
  )
}

export function EntryEditor({ editing }: { editing: NonNullable<Editing> }) {
  const { data, run, edit, patch, selection } = useStudio()
  const { noun, fields } = FIELDS[editing.list]
  const id = 'id' in editing ? editing.id : null
  const creating = isList(editing.list) && id === null
  const original = isList(editing.list)
    ? (data[editing.list] as unknown as ({ id: string } & Draft)[]).find((entry) => entry.id === id)
    : (data[editing.list] as unknown as Draft)
  const [draft, setDraft] = useState<Draft>(() => structuredClone(original ?? (isList(editing.list) ? blank(editing.list) : {})) as Draft)
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(original ?? (isList(editing.list) ? blank(editing.list) : {}))
  const categories = [...new Set(['web', 'hardware', 'ai', 'games', ...data.projects.map((project) => project.category)])]

  async function save(event: React.SyntheticEvent) {
    event.preventDefault()
    setSaving(true)
    // Old project links live in `url`; once a link is set here it takes over.
    const body: Draft = { ...draft }
    if (editing.list === 'projects') for (const key of ['sourceCodeUrl', 'previewUrl']) body[key] = String(body[key] ?? '').trim() || null
    const list = editing.list
    const ok = await run(async () => {
      if (!isList(list)) return api(`/data/${list}`, 'PUT', body)
      if (!creating) return api(`/data/${list}/${id}`, 'PUT', body)
      const created = await api<{ id: string }>(`/data/${list}`, 'POST', body)
      // A new entry joins the CV it was added from.
      if (list === 'projects') patch({ projectIds: [...selection.projectIds, created.id] })
      if (list === 'experiences') patch({ experienceIds: [...selection.experienceIds, created.id] })
      if (list === 'activities') patch({ activityIds: [...selection.activityIds, created.id] })
      if (list === 'summaries') patch({ summaryId: created.id })
      if (list === 'skills') patch({ skillsId: created.id })
    }, creating ? 'Added.' : 'Saved.')
    setSaving(false)
    if (ok) edit(null)
  }

  const canClose = () => !dirty || saving || window.confirm('Close without saving your changes?')

  return (
    <Modal label={`${creating ? 'Add' : 'Edit'} ${noun}`} className="drawer" canClose={canClose} onClose={() => edit(null)}>
      <form onSubmit={(event) => void save(event)}>
        <h2>{creating ? 'Add' : 'Edit'} {noun}</h2>
        <div className="fields">
          {fields.map((field) => {
            const value = draft[field.key]
            const set = (next: Value) => setDraft({ ...draft, [field.key]: next })
            if (field.kind === 'points') return <Rows key={field.key} label={field.label} rows={(value ?? []) as unknown as Record<string, string>[]} keys={['title', 'description']} names={['Point title', 'Point text']} onChange={(rows) => set(rows as never)} />
            if (field.kind === 'groups') return <Rows key={field.key} label={field.label} rows={(value ?? []) as unknown as Record<string, string>[]} keys={['label', 'items']} names={['Group name', 'Skills']} onChange={(rows) => set(rows as never)} />
            const inputId = `field-${field.key}`
            const common = { id: inputId, value: String(value ?? ''), 'aria-describedby': field.hint ? `${inputId}-hint` : undefined }
            return (
              <div key={field.key} className={field.wide ? 'field wide' : 'field'}>
                <label htmlFor={inputId}>{field.label}</label>
                {field.kind === 'area'
                  ? <textarea {...common} rows={7} onChange={(event) => set(event.target.value)} />
                  : field.kind === 'category'
                    ? <><input {...common} list="categories" onChange={(event) => set(event.target.value)} /><datalist id="categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></>
                    : <input {...common} onChange={(event) => set(event.target.value)} />}
                {field.hint && <span className="hint" id={`${inputId}-hint`}>{field.hint}</span>}
              </div>
            )
          })}
        </div>
        <div className="row-end sticky"><button type="button" className="ghost" onClick={() => canClose() && edit(null)}>Cancel</button><button className="button" disabled={saving || (!creating && !dirty)}>{saving ? 'Saving…' : creating ? 'Add' : 'Save'}</button></div>
      </form>
    </Modal>
  )
}
