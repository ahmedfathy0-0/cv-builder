import { findSkills, projectText, skillsText } from './match.ts'
import { projectLink, resolve } from './selection.ts'
import type { ResumeData, Selection } from './types.ts'

export type Severity = 'fix' | 'improve' | 'tip'
export type Path = (string | number)[]

export interface Issue {
  id: string
  rule: string
  severity: Severity
  /** Where it is, in words. */
  where: string
  title: string
  detail: string
  /** The text the issue is about, when there is one. */
  path?: Path
  /** Replacement for the text at `path`. Present only when the fix is safe to apply as is. */
  replacement?: string
}

export interface Analysis { issues: Issue[]; score: number }

const SPELLING: Record<string, string> = {
  implementeed: 'implemented', recieved: 'received', recieve: 'receive', seperate: 'separate', seperated: 'separated', acheived: 'achieved', acheive: 'achieve', teh: 'the', managment: 'management', enviroment: 'environment', developement: 'development', succesfully: 'successfully', sucessfully: 'successfully', responsable: 'responsible', experiance: 'experience', occured: 'occurred', wich: 'which', perfomance: 'performance', intergrated: 'integrated', algorithim: 'algorithm', definately: 'definitely', maintainance: 'maintenance', lenght: 'length', begining: 'beginning', calender: 'calendar', optimzed: 'optimized', dependancy: 'dependency', dependancies: 'dependencies',
}
/** Names with one correct spelling. Matched without case, replaced when the case is wrong. */
const NAMES = ['PHP', 'JavaScript', 'TypeScript', 'GitHub', 'GitLab', 'LinkedIn', 'PostgreSQL', 'MySQL', 'MongoDB', 'GraphQL', 'PyTorch', 'TensorFlow', 'OpenCV', 'NumPy', 'OpenGL', 'FastAPI']

const MARKS: Record<Severity, number> = { fix: 6, improve: 3, tip: 1 }
/** One kind of issue can only cost this much, so a single habit does not sink the score. */
const RULE_LIMIT = 15

const matchCase = (from: string, to: string) => (/^[A-Z]/.test(from) ? to[0]!.toUpperCase() + to.slice(1) : to)

function correctSpelling(text: string): string {
  let result = text.replace(/[A-Za-z]+/g, (word) => {
    const right = SPELLING[word.toLowerCase()]
    return right ? matchCase(word, right) : word
  })
  for (const name of NAMES) result = result.replace(new RegExp(`(?<![\\w./@-])${name}(?![\\w/@-]|\\.\\w)`, 'gi'), name)
  return result
}

const fixRepeats = (text: string) => text.replace(/\b([A-Za-z]{2,}) \1\b/g, (all, word: string) => (/^(that|had)$/i.test(word) ? all : word))
const fixPunctuation = (text: string) => text.replace(/(?<!\.)\.\.(?!\.)/g, '.').replace(/,,+/g, ',').replace(/ +([,.;:])(?=\s|$)/g, '$1').replace(/(\S) {2,}(?=\S)/g, '$1 ')

interface Text { path: Path; where: string; text: string; bullet: boolean }

function texts(data: ResumeData, selection: Selection): Text[] {
  const chosen = resolve(data, selection)
  const found: Text[] = []
  const bullets = (list: 'experiences' | 'projects' | 'activities', entry: { id: string; items: { title: string; description: string }[] }, where: string) => {
    const index = data[list].findIndex((item) => item.id === entry.id)
    entry.items.forEach((item, i) => found.push({ path: [list, index, 'items', i, 'description'], where: `${where}, ${item.title || `point ${i + 1}`}`, text: item.description, bullet: true }))
  }
  if (chosen.summary) found.push({ path: ['summaries', data.summaries.indexOf(chosen.summary), 'content'], where: `Summary, ${chosen.summary.variant}`, text: chosen.summary.content, bullet: false })
  chosen.experiences.forEach((entry) => bullets('experiences', entry, entry.company))
  chosen.projects.forEach((entry) => bullets('projects', entry, entry.name))
  chosen.activities.forEach((entry) => bullets('activities', entry, entry.organization))
  if (chosen.skills) {
    const index = data.skills.indexOf(chosen.skills)
    chosen.skills.categories.forEach((category, i) => found.push({ path: ['skills', index, 'categories', i, 'items'], where: `Skills, ${category.label}`, text: category.items, bullet: false }))
  }
  return found
}

export function analyze(data: ResumeData, selection: Selection): Analysis {
  const issues: Issue[] = []
  const add = (issue: Omit<Issue, 'id'>) => issues.push({ ...issue, id: `${issue.rule}:${issue.path?.join('.') ?? `${issue.where}:${issue.title}`}` })
  const chosen = resolve(data, selection)
  const all = texts(data, selection)

  for (const { path, where, text, bullet } of all) {
    const at = { path, where }
    const spelled = correctSpelling(text)
    if (spelled !== text) add({ ...at, rule: 'spelling', severity: 'fix', title: 'Spelling', detail: 'A word is misspelled or has the wrong capitals.', replacement: spelled })
    const repeated = fixRepeats(text)
    if (repeated !== text) add({ ...at, rule: 'repeated-word', severity: 'fix', title: 'Repeated word', detail: 'The same word appears twice in a row.', replacement: repeated })
    const punctuated = fixPunctuation(text)
    if (punctuated !== text) add({ ...at, rule: 'punctuation', severity: 'fix', title: 'Punctuation', detail: 'There is a doubled mark or an extra space.', replacement: punctuated })
    if (/\b(?:will|going to|look(?:ing)? forward to)\b/i.test(text)) add({ ...at, rule: 'future-tense', severity: 'fix', title: 'Written about the future', detail: 'Recruiters read this as work not done yet. Say what you did, or what the role covers.' })
    if (/\b(?:I|I'm|I’m|my|me)\b/.test(text)) add({ ...at, rule: 'first-person', severity: 'improve', title: 'Uses “I” or “my”', detail: 'CV points usually start with a verb: “Built…”, “Designed…”.' })
    if (!bullet) continue
    if (!text.trim()) { add({ ...at, rule: 'empty', severity: 'fix', title: 'Empty point', detail: 'Write the point or remove it.' }); continue }
    if (/^(?:responsible for|worked on|helped|assisted|participated|involved in|was |had )/i.test(text.trim())) add({ ...at, rule: 'weak-opening', severity: 'improve', title: 'Weak opening', detail: 'Start with what you did: led, built, designed, reduced.' })
    if (text.length > 240) add({ ...at, rule: 'too-long', severity: 'improve', title: 'Long point', detail: `${text.length} characters. Split it or cut it to about two lines (under 240).` })
    else if (text.length < 30) add({ ...at, rule: 'too-short', severity: 'tip', title: 'Very short point', detail: 'Add how you did it or what came out of it.' })
  }

  for (const entry of [...chosen.experiences.map((e) => ({ name: e.company, items: e.items })), ...chosen.projects.map((p) => ({ name: p.name, items: p.items }))]) {
    if (entry.items.length && !entry.items.some((item) => /\d/.test(item.description.replace(/\b(?:3D|2D|[A-Z]+\d+)\b/g, '')))) {
      add({ rule: 'no-numbers', severity: 'tip', where: entry.name, title: 'No numbers', detail: 'Add one real figure: users, speed, size, accuracy or time saved.' })
    }
  }

  const openings = new Map<string, number>()
  for (const { text, bullet } of all) if (bullet) {
    const verb = /^[A-Za-z]+/.exec(text.trim())?.[0].toLowerCase()
    if (verb) openings.set(verb, (openings.get(verb) ?? 0) + 1)
  }
  for (const [verb, count] of openings) if (count >= 4) add({ rule: 'repeated-verb', severity: 'tip', where: 'Whole CV', title: `“${verb[0]!.toUpperCase()}${verb.slice(1)}” opens ${count} points`, detail: 'Vary some of them: engineered, led, shipped, automated, reduced.' })

  const ends = all.filter((t) => t.bullet && t.text.trim()).map((t) => /[.!?]$/.test(t.text.trim()))
  if (ends.some(Boolean) && ends.some((end) => !end)) add({ rule: 'mixed-endings', severity: 'tip', where: 'Whole CV', title: 'Some points end with a period, some don’t', detail: `${ends.filter(Boolean).length} do and ${ends.filter((end) => !end).length} don’t. Pick one.` })

  const links = new Map<string, string[]>()
  chosen.projects.forEach((project) => {
    const link = projectLink(project)
    if (!link) return void add({ rule: 'no-link', severity: 'tip', where: project.name, title: 'No link', detail: 'Add the code or a live demo if it is public.' })
    if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(link)) add({ rule: 'bad-link', severity: 'fix', where: project.name, title: 'Link looks wrong', detail: `“${link}” should start with https://` })
    const key = link.toLowerCase().replace(/(?:\.git)?\/*$/, '')
    links.set(key, [...(links.get(key) ?? []), project.name])
  })
  for (const [, names] of links) if (names.length > 1) add({ rule: 'shared-link', severity: 'fix', where: names.join(' and '), title: 'Same link on two projects', detail: 'One of them probably points to the wrong place.' })

  const { personalInfo, education } = data
  if (selection.contacts.includes('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalInfo.email)) add({ rule: 'email', severity: 'fix', where: 'Personal info', title: 'Email looks wrong', detail: 'Check the address.' })
  if (selection.contacts.includes('address') && /\b\d{5}\b/.test(personalInfo.address)) {
    add({ rule: 'private-address', severity: 'improve', where: 'Personal info', title: 'Shows your postcode', detail: 'City and country are enough on a CV you share.', path: ['personalInfo', 'address'], replacement: personalInfo.address.replace(/[,\s]*\b\d{5}\b/, '').trim() })
  }
  if (selection.sectionOrder.includes('education') && Number(education.startYear) > Number(education.endYear || Infinity)) add({ rule: 'dates', severity: 'fix', where: 'Education', title: 'Dates are reversed', detail: 'The end year is before the start year.' })
  if (selection.sectionOrder.includes('projects') && chosen.projects.length > 6) add({ rule: 'many-projects', severity: 'tip', where: 'Projects', title: `${chosen.projects.length} projects`, detail: 'Three to five strong ones read better than many.' })
  if (!chosen.experiences.length && !chosen.projects.length) add({ rule: 'no-work', severity: 'fix', where: 'Whole CV', title: 'No experience or projects', detail: 'Include at least one.' })

  if (chosen.skills) {
    const listed = findSkills(skillsText(chosen.skills))
    const missing = new Set(chosen.projects.flatMap((project) => [...findSkills(projectText(project)).keys()]).filter((name) => !listed.has(name)))
    if (missing.size) add({ rule: 'missing-skills', severity: 'tip', where: `Skills, ${chosen.skills.label}`, title: 'Skills you use but don’t list', detail: [...missing].slice(0, 10).join(', ') })
  }

  const order: Record<Severity, number> = { fix: 0, improve: 1, tip: 2 }
  issues.sort((a, b) => order[a.severity] - order[b.severity])
  const cost = new Map<string, number>()
  for (const issue of issues) cost.set(issue.rule, Math.min(RULE_LIMIT, (cost.get(issue.rule) ?? 0) + MARKS[issue.severity]))
  return { issues, score: Math.max(0, 100 - [...cost.values()].reduce((sum, n) => sum + n, 0)) }
}

/** Returns a copy of the data with one value replaced. */
export function setAt<T>(data: T, path: Path, value: unknown): T {
  const copy = structuredClone(data)
  let target = copy as Record<string | number, unknown>
  for (const key of path.slice(0, -1)) target = target[key] as Record<string | number, unknown>
  target[path.at(-1)!] = value
  return copy
}

export function applyFix(data: ResumeData, issue: Issue): ResumeData {
  return issue.path && issue.replacement !== undefined ? setAt(data, issue.path, issue.replacement) : data
}
