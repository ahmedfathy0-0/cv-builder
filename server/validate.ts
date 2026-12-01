import { randomUUID } from 'node:crypto'
import { LISTS, STATUSES, type Application, type ListName, type ResumeData, type Workspace } from '../shared/types.ts'
import { HttpError } from './errors.ts'

type Raw = Record<string, unknown>
type Kind = 'text' | 'optional' | 'link' | 'items' | 'categories'

const object = (value: unknown, label: string): Raw => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, `${label} should be an object.`)
  return value as Raw
}
const text = (value: unknown, label: string): string => {
  if (typeof value !== 'string') throw new HttpError(400, `${label} should be text.`)
  if (value.length > 20_000) throw new HttpError(400, `${label} is too long.`)
  return value
}
const list = (value: unknown, label: string): unknown[] => {
  if (!Array.isArray(value)) throw new HttpError(400, `${label} should be a list.`)
  return value
}

const KINDS: Record<Kind, (value: unknown, label: string) => unknown> = {
  text,
  optional: (value, label) => (value === undefined || value === null ? undefined : text(value, label)),
  link: (value, label) => (value === undefined || value === null ? null : text(value, label)),
  items: (value, label) => list(value, label).map((item, i) => {
    const raw = object(item, `${label} ${i + 1}`)
    return { title: text(raw.title, `${label} ${i + 1} title`), description: text(raw.description, `${label} ${i + 1} description`) }
  }),
  categories: (value, label) => list(value, label).map((item, i) => {
    const raw = object(item, `${label} ${i + 1}`)
    return { label: text(raw.label, `${label} ${i + 1} label`), items: text(raw.items, `${label} ${i + 1} items`) }
  }),
}

const SHAPES: Record<ListName, Record<string, Kind>> = {
  summaries: { variant: 'text', content: 'text' },
  experiences: { variant: 'optional', company: 'text', location: 'text', role: 'text', dates: 'text', items: 'items' },
  projects: { name: 'text', url: 'optional', linkType: 'optional', previewUrl: 'link', sourceCodeUrl: 'link', technologies: 'text', year: 'text', category: 'text', items: 'items' },
  activities: { organization: 'text', location: 'text', role: 'text', dates: 'text', items: 'items' },
  skills: { variant: 'optional', label: 'text', categories: 'categories' },
}
const PERSONAL = ['name', 'title', 'email', 'phone', 'linkedin', 'github', 'portfolio', 'address']
const EDUCATION = ['university', 'location', 'degree', 'gpa', 'startYear']

function shaped(value: unknown, shape: Record<string, Kind>, label: string): Raw {
  const raw = object(value, label)
  const result: Raw = {}
  for (const [key, kind] of Object.entries(shape)) {
    const checked = KINDS[kind](raw[key], `${label}: ${key}`)
    if (checked !== undefined) result[key] = checked
  }
  return result
}

export function isList(name: string): name is ListName {
  return (LISTS as readonly string[]).includes(name)
}

export function parseEntry(name: ListName, value: unknown, id?: string): Raw & { id: string } {
  const raw = object(value, name)
  const given = typeof raw.id === 'string' && /^[\w-]{1,80}$/.test(raw.id) ? raw.id : randomUUID()
  return { id: id ?? given, ...shaped(raw, SHAPES[name], name) }
}

export function parseFixed(name: 'personalInfo' | 'education', value: unknown): Raw {
  const raw = object(value, name)
  const keys = name === 'personalInfo' ? PERSONAL : EDUCATION
  const result: Raw = {}
  for (const key of keys) result[key] = text(raw[key], `${name}: ${key}`)
  if (name === 'education' && raw.endYear !== undefined) result.endYear = text(raw.endYear, 'education: endYear')
  return result
}

export function parseData(value: unknown): ResumeData {
  const raw = object(value, 'The file')
  const result: Raw = { personalInfo: parseFixed('personalInfo', raw.personalInfo), education: parseFixed('education', raw.education) }
  for (const name of LISTS) {
    const entries = list(raw[name], name).map((entry) => parseEntry(name, entry))
    if (new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new HttpError(400, `${name} has two entries with the same id.`)
    result[name] = entries
  }
  return result as unknown as ResumeData
}

export function parseApplication(value: unknown, existing?: Application): Application {
  const raw = object(value, 'application')
  const merged: Raw = { company: '', role: '', link: '', status: 'saved', date: new Date().toLocaleDateString('sv-SE'), notes: '', versionId: null, jobText: '', ...existing, ...raw }
  const status = STATUSES.find((option) => option === merged.status)
  if (!status) throw new HttpError(400, `status should be one of: ${STATUSES.join(', ')}.`)
  const link = text(merged.link, 'link').trim()
  if (link && !/^https?:\/\//i.test(link)) throw new HttpError(400, 'link should start with http:// or https://')
  return {
    id: existing?.id ?? randomUUID(), company: text(merged.company, 'company'), role: text(merged.role, 'role'), link, status,
    date: text(merged.date, 'date'), notes: text(merged.notes, 'notes'), jobText: text(merged.jobText, 'jobText'),
    versionId: merged.versionId === null ? null : text(merged.versionId, 'versionId'),
  }
}

/** The workspace only comes from this server, so a light check is enough. */
export function parseWorkspace(value: unknown): Workspace {
  const raw = object(value, 'workspace')
  return {
    versions: list(raw.versions, 'versions') as Workspace['versions'],
    applications: list(raw.applications, 'applications') as Workspace['applications'],
    activeVersionId: typeof raw.activeVersionId === 'string' ? raw.activeVersionId : null,
  }
}
