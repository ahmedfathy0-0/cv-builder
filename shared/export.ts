import { projectLink, resolve } from './selection.ts'
import type { ResumeData, SectionName, Selection } from './types.ts'

interface Block { heading: string; entries: { title: string; meta: string; link?: string; points: string[] }[] }

const dash = (text: string) => text.replace(/\s*--\s*/g, ' – ')

function blocks(data: ResumeData, selection: Selection): Block[] {
  const chosen = resolve(data, selection)
  const points = (items: { title: string; description: string }[]) => items.map((item) => (item.title ? `${item.title}: ${item.description}` : item.description))
  const make: Record<SectionName, () => Block> = {
    summary: () => ({ heading: 'Professional summary', entries: chosen.summary ? [{ title: '', meta: '', points: [chosen.summary.content] }] : [] }),
    education: () => {
      const e = data.education
      return { heading: 'Education', entries: [{ title: e.university, meta: `${e.location} | ${e.endYear ? `${e.startYear} – ${e.endYear}` : e.startYear}`, points: [`${e.degree}${e.gpa ? `, GPA: ${e.gpa}` : ''}`] }] }
    },
    experience: () => ({ heading: selection.experiencesSectionTitle || 'Experience', entries: chosen.experiences.map((e) => ({ title: `${e.role}, ${e.company}`, meta: `${e.location} | ${dash(e.dates)}`, points: points(e.items) })) }),
    projects: () => ({ heading: selection.projectsSectionTitle || 'Projects', entries: chosen.projects.map((p) => ({ title: p.name, meta: [p.technologies, p.year].filter(Boolean).join(' | '), link: projectLink(p), points: points(p.items) })) }),
    activities: () => ({ heading: 'Student activities', entries: chosen.activities.map((a) => ({ title: `${a.role}, ${a.organization}`, meta: `${a.location} | ${dash(a.dates)}`, points: points(a.items) })) }),
    skills: () => ({ heading: 'Technical skills', entries: chosen.skills ? [{ title: '', meta: '', points: chosen.skills.categories.map((c) => `${c.label}: ${c.items}`) }] : [] }),
  }
  return selection.sectionOrder.map((section) => make[section]()).filter((block) => block.entries.length)
}

const contacts = (data: ResumeData, selection: Selection) => selection.contacts.map((field) => data.personalInfo[field]).filter(Boolean)

/** What an applicant tracking system sees. */
export function toPlainText(data: ResumeData, selection: Selection): string {
  const lines = [data.personalInfo.name, selection.title || data.personalInfo.title, contacts(data, selection).join(' | ')]
  for (const block of blocks(data, selection)) {
    lines.push('', block.heading.toUpperCase())
    for (const entry of block.entries) {
      if (entry.title) lines.push(`${entry.title}${entry.meta ? ` (${entry.meta})` : ''}`)
      if (entry.link) lines.push(entry.link)
      for (const point of entry.points) lines.push(entry.title ? `- ${point}` : point)
    }
  }
  return lines.join('\n') + '\n'
}

export function toMarkdown(data: ResumeData, selection: Selection): string {
  const lines = [`# ${data.personalInfo.name}`, '', `**${selection.title || data.personalInfo.title}**`, '', contacts(data, selection).join(' | ')]
  for (const block of blocks(data, selection)) {
    lines.push('', `## ${block.heading}`, '')
    for (const entry of block.entries) {
      if (entry.title) lines.push(`### ${entry.link ? `[${entry.title}](${entry.link})` : entry.title}`, '', ...(entry.meta ? [`*${entry.meta}*`, ''] : []))
      lines.push(...entry.points.map((point) => `- ${point}`), '')
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}
