import { CONTACTS, DENSITIES, SECTIONS, TEMPLATES, type ResumeData, type Selection } from './types.ts'

export const DEFAULT_ACCENT = '#1f5fd0'

export function defaultSelection(data: ResumeData): Selection {
  return {
    title: '',
    summaryId: data.summaries[0]?.id ?? null,
    experienceIds: data.experiences.slice(0, 1).map((item) => item.id),
    projectIds: data.projects.slice(0, 4).map((item) => item.id),
    activityIds: data.activities.map((item) => item.id),
    skillsId: data.skills[0]?.id ?? null,
    sectionOrder: [...SECTIONS],
    projectsSectionTitle: 'Projects',
    experiencesSectionTitle: 'Experience',
    contacts: [...CONTACTS],
    template: 'classic',
    density: 'normal',
    accent: DEFAULT_ACCENT,
  }
}

type Loose = Partial<Record<keyof Selection, unknown>> & { compactPdf?: unknown }

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.find((option) => option === value) ?? fallback

/** Makes any saved selection safe to use: unknown ids go, missing fields get defaults. */
export function normalizeSelection(input: unknown, data: ResumeData): Selection {
  const base = defaultSelection(data)
  const raw: Loose = input && typeof input === 'object' ? (input as Loose) : {}
  const ids = (value: unknown, list: { id: string }[], fallback: string[]) =>
    Array.isArray(value) ? [...new Set(value)].filter((id): id is string => list.some((item) => item.id === id)) : fallback
  const one = (value: unknown, list: { id: string }[], fallback: string | null) =>
    value === undefined ? fallback : (list.find((item) => item.id === value)?.id ?? null)
  const text = (value: unknown, fallback: string) => (typeof value === 'string' ? value : fallback)
  const subset = <T extends string>(value: unknown, allowed: readonly T[], fallback: T[]) =>
    Array.isArray(value) ? [...new Set(value)].filter((v): v is T => allowed.includes(v as T)) : fallback

  return {
    title: text(raw.title, base.title),
    summaryId: one(raw.summaryId, data.summaries, base.summaryId),
    experienceIds: ids(raw.experienceIds, data.experiences, base.experienceIds),
    projectIds: ids(raw.projectIds, data.projects, base.projectIds),
    activityIds: ids(raw.activityIds, data.activities, base.activityIds),
    skillsId: one(raw.skillsId, data.skills, base.skillsId),
    sectionOrder: subset(raw.sectionOrder, SECTIONS, base.sectionOrder),
    projectsSectionTitle: text(raw.projectsSectionTitle, base.projectsSectionTitle),
    experiencesSectionTitle: text(raw.experiencesSectionTitle, base.experiencesSectionTitle),
    contacts: subset(raw.contacts, CONTACTS, base.contacts),
    template: pick(raw.template, TEMPLATES, base.template),
    density: pick(raw.density, DENSITIES, raw.compactPdf === true ? 'compact' : base.density),
    accent: /^#[0-9a-f]{6}$/i.test(String(raw.accent)) ? String(raw.accent) : base.accent,
  }
}

const byIds = <T extends { id: string }>(ids: string[], list: T[]): T[] =>
  ids.map((id) => list.find((item) => item.id === id)).filter((item): item is T => item !== undefined)

/** The entries a CV contains, in order. Hidden sections come back empty. */
export function resolve(data: ResumeData, selection: Selection) {
  const on = (section: (typeof SECTIONS)[number]) => selection.sectionOrder.includes(section)
  return {
    summary: on('summary') ? data.summaries.find((item) => item.id === selection.summaryId) : undefined,
    experiences: on('experience') ? byIds(selection.experienceIds, data.experiences) : [],
    projects: on('projects') ? byIds(selection.projectIds, data.projects) : [],
    activities: on('activities') ? byIds(selection.activityIds, data.activities) : [],
    skills: on('skills') ? data.skills.find((item) => item.id === selection.skillsId) : undefined,
  }
}

export function projectLink(project: { sourceCodeUrl?: string | null; previewUrl?: string | null; url?: string }): string {
  return project.sourceCodeUrl?.trim() || project.previewUrl?.trim() || project.url?.trim() || ''
}
