import { projectLink, resolve } from '../shared/selection.ts'
import type { Density, ResumeData, ResumeItem, SectionName, Selection, Template } from '../shared/types.ts'

const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}', '&': '\\&', '#': '\\#', '%': '\\%', $: '\\$', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '<': '\\textless{}', '>': '\\textgreater{}', '"': "''",
}

export function escapeLatex(text: string): string {
  return text.replace(/[\\&#%$_{}~^<>"]/g, (char) => SPECIAL[char]!)
}

/** Only web and mail addresses, with every character LaTeX treats specially encoded. */
export function escapeUrl(url: string): string {
  const trimmed = url.trim()
  if (!/^(?:https?:\/\/|mailto:)/i.test(trimmed)) return ''
  return trimmed
    .replace(/[\s{}\\^"<>`|]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
    .replace(/[%#&_~$]/g, (char) => (char === '~' ? '\\string~' : char === '_' || char === '$' ? char === '$' ? '\\%24' : '\\_' : `\\${char}`))
}

const SWAPS: Record<string, string> = { '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '≈': '~', '•': '-', '\u00a0': ' ', '\u2009': ' ', '\u200b': '', '−': '-', '…': '...', '“': '"', '”': '"', '’': "'", '‘': "'", '–': '--', '—': '---' }

/** Replaces symbols the fonts cannot print, and reports anything left out. */
export function cleanText(text: string): { text: string; dropped: string[] } {
  const dropped: string[] = []
  const cleaned = [...text.normalize('NFC')].map((char) => {
    if (char in SWAPS) return SWAPS[char]!
    const code = char.codePointAt(0)!
    if (code === 10 || (code >= 32 && code < 127) || (code >= 0xa1 && code <= 0x17f)) return char
    if (code < 32 || (code >= 0xfe00 && code <= 0xfe0f)) return ''
    dropped.push(char)
    return ''
  }).join('')
  return { text: cleaned, dropped }
}

interface Spacing { font: string; side: number; top: number; line: number; section: number; afterRule: number; entry: number; afterHead: number; item: number }

/** Sizes in points, margins in inches. No negative gaps, so lines never overlap. */
const SPACING: Record<Density, Spacing> = {
  roomy: { font: '11pt', side: 0.65, top: 0.6, line: 1.08, section: 11, afterRule: 6, entry: 7, afterHead: 2.5, item: 2.5 },
  normal: { font: '11pt', side: 0.55, top: 0.5, line: 1.0, section: 8, afterRule: 4.5, entry: 5, afterHead: 1.5, item: 1.5 },
  compact: { font: '10pt', side: 0.5, top: 0.45, line: 0.98, section: 6, afterRule: 3.5, entry: 3.5, afterHead: 1, item: 0.8 },
  tight: { font: '10pt', side: 0.42, top: 0.35, line: 0.94, section: 4, afterRule: 2.5, entry: 2, afterHead: 0.5, item: 0.2 },
}

const FONTS: Record<Template, string> = {
  classic: '\\usepackage{lmodern}',
  modern: '\\usepackage[scaled=0.9]{helvet}\n\\renewcommand{\\familydefault}{\\sfdefault}',
  editorial: '\\usepackage{charter}',
}

const HEADINGS: Record<Template, string> = {
  classic: '\\large\\bfseries',
  modern: '\\large\\bfseries\\color{accent}',
  editorial: '\\large\\scshape\\color{accent}',
}

function preamble(selection: Selection): string {
  const s = SPACING[selection.density]
  const accent = /^#[0-9a-f]{6}$/i.test(selection.accent) ? selection.accent.slice(1) : '000000'
  const rule = selection.template === 'modern' ? '\\color{accent}\\titlerule[1pt]' : '\\titlerule'
  return `\\documentclass[letterpaper,${s.font}]{article}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{textcomp}
${FONTS[selection.template]}
\\usepackage[letterpaper,left=${s.side}in,right=${s.side}in,top=${s.top}in,bottom=${s.top}in]{geometry}
\\usepackage{titlesec}
\\usepackage{xcolor}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\definecolor{accent}{HTML}{${accent.toUpperCase()}}
\\pagestyle{empty}
\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\parindent}{0pt}
\\setlength{\\tabcolsep}{0pt}
\\linespread{${s.line}}\\selectfont
\\emergencystretch=2em
\\titleformat{\\section}{${HEADINGS[selection.template]}}{}{0em}{}[{${rule}}]
\\titlespacing*{\\section}{0pt}{${s.section}pt}{${s.afterRule}pt}
\\setlist[itemize]{leftmargin=1.3em,label=\\textbullet,topsep=${s.afterHead}pt,itemsep=${s.item}pt,parsep=0pt,partopsep=0pt}
\\newcommand{\\entrygap}{\\par\\vspace{${s.entry}pt}}
% Left part wraps, right part stays on the first line.
\\newcommand{\\entryhead}[3][0.74]{\\par\\noindent\\begin{minipage}[t]{#1\\textwidth}\\raggedright #2\\end{minipage}\\hfill\\begin{minipage}[t]{\\dimexpr 0.99\\textwidth-#1\\textwidth}\\raggedleft\\small\\itshape #3\\end{minipage}\\par}
`
}

export function generateLatex(data: ResumeData, selection: Selection): { latex: string; warnings: string[] } {
  const dropped = new Set<string>()
  const t = (value: string | undefined | null) => {
    const { text, dropped: lost } = cleanText(String(value ?? ''))
    lost.forEach((char) => dropped.add(char))
    return escapeLatex(text)
  }
  const link = (url: string, label: string) => {
    const safe = escapeUrl(url)
    return safe ? `\\href{${safe}}{${label}}` : label
  }
  const points = (items: ResumeItem[]) => {
    const rows = items.filter((item) => item.title.trim() || item.description.trim())
      .map((item) => `  \\item\\small ${item.title.trim() ? `\\textbf{${t(item.title)}:} ` : ''}${t(item.description)}`)
    return rows.length ? `\\begin{itemize}\n${rows.join('\n')}\n\\end{itemize}` : ''
  }
  const entry = (title: string, detail: string, right: string, items: ResumeItem[], width = '') =>
    `\\entryhead${width}{\\textbf{${title}}${detail ? ` \\textbar{} \\textit{\\small ${detail}}` : ''}}{${right}}\n${points(items)}`
  const section = (title: string, entries: string[]) => (entries.length ? `\\section{${title}}\n${entries.join('\n\\entrygap\n')}\n` : '')

  const { personalInfo: info, education: edu } = data
  const chosen = resolve(data, selection)
  const contact: Record<string, string> = {
    email: info.email && link(`mailto:${info.email}`, t(info.email)),
    phone: t(info.phone),
    linkedin: info.linkedin && link(info.linkedin, 'LinkedIn'),
    github: info.github && link(info.github, 'GitHub'),
    portfolio: info.portfolio && link(info.portfolio, 'Portfolio'),
    address: t(info.address),
  }
  const name = `{\\Huge\\bfseries${selection.template === 'classic' ? '' : '\\color{accent}'} ${t(info.name)}}`
  const left = selection.template === 'modern'
  const heading = [
    left ? '' : '\\begin{center}',
    `${name}\\\\[3pt]`,
    `${t(selection.title || info.title)}\\\\[2pt]`,
    `{\\small ${selection.contacts.map((field) => contact[field]).filter(Boolean).join(' \\textbar{} ')}}`,
    left ? '\\par' : '\\end{center}',
  ].filter(Boolean).join('\n')

  const place = (...parts: string[]) => parts.filter((part) => part.trim()).map(t).join(' \\textbar{} ')
  const build: Record<SectionName, () => string> = {
    summary: () => (chosen.summary ? section('Professional Summary', [`{\\small ${t(chosen.summary.content)}\\par}`]) : ''),
    education: () => section('Education', [`\\entryhead{\\textbf{${t(edu.university)}}\\\\\\textit{\\small ${t(edu.degree)}${edu.gpa ? `; GPA: ${t(edu.gpa)}` : ''}}}{${t(edu.location)}\\\\${t(edu.endYear ? `${edu.startYear} -- ${edu.endYear}` : edu.startYear)}}`]),
    experience: () => section(t(selection.experiencesSectionTitle || 'Experience'), chosen.experiences.map((e) => entry(t(e.company), t(e.role), place(e.location, e.dates), e.items))),
    projects: () => section(t(selection.projectsSectionTitle || 'Projects'), chosen.projects.map((p) => entry(link(projectLink(p), t(p.name)), t(p.technologies), t(p.year), p.items, p.year.length < 10 ? '[0.88]' : ''))),
    activities: () => section('Student Activities', chosen.activities.map((a) => entry(t(a.organization), t(a.role), place(a.location, a.dates), a.items))),
    skills: () => (chosen.skills ? section('Technical Skills', [`\\begin{itemize}\n${chosen.skills.categories.map((c) => `  \\item\\small \\textbf{${t(c.label)}:} ${t(c.items)}`).join('\n')}\n\\end{itemize}`]) : ''),
  }
  const body = selection.sectionOrder.map((name) => build[name]()).join('\n')
  const latex = `${preamble(selection)}\\begin{document}\n${heading}\n\n${body}\\end{document}\n`
  return { latex, warnings: dropped.size ? [`These characters can’t be printed and were left out: ${[...dropped].join(' ')}`] : [] }
}
