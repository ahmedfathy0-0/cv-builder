import { describe, expect, it } from 'vitest'
import { analyze, applyFix } from './analysis.ts'
import { toMarkdown, toPlainText } from './export.ts'
import { sampleData } from './fixtures.ts'
import { findSkills, matchJob } from './match.ts'
import { defaultSelection, normalizeSelection } from './selection.ts'

const all = () => {
  const data = sampleData()
  return { data, selection: { ...defaultSelection(data), projectIds: data.projects.map((p) => p.id) } }
}

describe('selection', () => {
  it('drops ids that no longer exist', () => {
    const data = sampleData()
    const result = normalizeSelection({ ...defaultSelection(data), projectIds: ['gone', 'cpu'], summaryId: 'gone' }, data)
    expect(result.projectIds).toEqual(['cpu'])
    expect(result.summaryId).toBeNull()
  })
  it('fills in fields missing from older saved versions', () => {
    const result = normalizeSelection({ projectIds: ['cpu'], compactPdf: true }, sampleData())
    expect(result.density).toBe('compact')
    expect(result.template).toBe('classic')
    expect(result.sectionOrder.length).toBeGreaterThan(0)
  })
})

describe('analyze', () => {
  const titles = (edit: (d: ReturnType<typeof sampleData>) => void) => {
    const { data, selection } = all()
    edit(data)
    return analyze(data, selection).issues.map((issue) => issue.rule)
  }
  it('gives a clean CV no urgent issues', () => {
    const { data, selection } = all()
    expect(analyze(data, selection).issues.filter((i) => i.severity === 'fix')).toEqual([])
  })
  it('finds spelling mistakes and fixes them without touching anything else', () => {
    const { data, selection } = all()
    data.projects[0]!.items[0]!.description = 'Implementeed a store with PhP for 10 users.'
    const issue = analyze(data, selection).issues.find((i) => i.rule === 'spelling')!
    const fixed = applyFix(data, issue)
    expect(fixed.projects[0]!.items[0]!.description).toBe('Implemented a store with PHP for 10 users.')
    expect(data.projects[0]!.items[0]!.description).toContain('Implementeed')
  })
  it('does not flag correct words that contain a mistake', () => {
    expect(titles((d) => { d.projects[0]!.items[0]!.description = 'Built GitHub Actions for JavaScript and PHP, 3 repos.' })).not.toContain('spelling')
  })
  it('finds double punctuation and repeated words', () => {
    expect(titles((d) => { d.summaries[0]!.content = 'Engineer in the the field of web..' })).toEqual(expect.arrayContaining(['repeated-word', 'punctuation']))
  })
  it('keeps an intentional ellipsis', () => {
    expect(titles((d) => { d.summaries[0]!.content = 'Engineer building React and more...' })).not.toContain('punctuation')
  })
  it('flags future tense, first person and weak openings', () => {
    expect(titles((d) => { d.experiences[0]!.items[0]!.description = 'I will gain experience in 2 teams.' })).toEqual(expect.arrayContaining(['future-tense', 'first-person']))
    expect(titles((d) => { d.experiences[0]!.items[0]!.description = 'Responsible for 3 sites.' })).toContain('weak-opening')
  })
  it('flags a postcode in the address and can remove it', () => {
    const { data, selection } = all()
    data.personalInfo.address = 'Haram, Giza, Egypt 12556'
    const issue = analyze(data, selection).issues.find((i) => i.rule === 'private-address')!
    expect(applyFix(data, issue).personalInfo.address).toBe('Haram, Giza, Egypt')
  })
  it('ignores the address when it is not shown', () => {
    const { data, selection } = all()
    data.personalInfo.address = 'Giza, Egypt 12556'
    expect(analyze(data, { ...selection, contacts: ['email'] }).issues.map((i) => i.rule)).not.toContain('private-address')
  })
  it('flags two projects that share a link', () => {
    expect(titles((d) => { d.projects[1]!.sourceCodeUrl = d.projects[0]!.sourceCodeUrl! })).toContain('shared-link')
  })
  it('suggests skills used in projects but missing from the list', () => {
    const { data, selection } = all()
    const issue = analyze(data, selection).issues.find((i) => i.rule === 'missing-skills')!
    expect(issue.detail).toContain('Docker')
    expect(issue.detail).not.toContain('React,')
  })
  it('only looks at what the CV includes', () => {
    const { data, selection } = all()
    data.projects[1]!.items[0]!.description = 'Recieved data.'
    expect(analyze(data, { ...selection, projectIds: ['shop'] }).issues.map((i) => i.rule)).not.toContain('spelling')
  })
  it('keeps the score between 0 and 100 and lowers it for issues', () => {
    const { data, selection } = all()
    const before = analyze(data, selection).score
    data.summaries[0]!.content = 'I will will recieve..'
    data.projects.forEach((p) => { p.items = [{ title: 'x', description: 'Responsible for teh thing..' }] })
    const after = analyze(data, selection).score
    expect(after).toBeLessThan(before)
    expect(after).toBeGreaterThanOrEqual(0)
    expect(before).toBeLessThanOrEqual(100)
  })
})

describe('match', () => {
  it('finds skills under their usual names', () => {
    expect([...findSkills('ReactJS, node.js, Postgres and K8s').keys()]).toEqual(expect.arrayContaining(['React', 'Node.js', 'PostgreSQL', 'Kubernetes']))
  })
  it('tells similar names apart', () => {
    const found = [...findSkills('Java and C++ with C# and SystemVerilog').keys()]
    expect(found).toEqual(expect.arrayContaining(['Java', 'C++', 'C#', 'SystemVerilog']))
    expect(found).not.toContain('JavaScript')
    expect(found).not.toContain('Verilog')
    expect(found).not.toContain('C')
  })
  it('does not mistake ordinary words for skills', () => {
    expect([...findSkills('You will go to the rest of the team and express ideas. See section C for more.').keys()]).toEqual([])
  })
  it('reports covered and missing keywords', () => {
    const { data, selection } = all()
    const result = matchJob(data, selection, 'We need React, TypeScript, Docker and Kubernetes.')
    expect(result.keywords.filter((k) => k.covered).map((k) => k.name).sort()).toEqual(['Docker', 'React', 'TypeScript'])
    expect(result.keywords.filter((k) => !k.covered).map((k) => k.name)).toEqual(['Kubernetes'])
    expect(result.coverage).toBe(75)
  })
  it('recommends the version of you the job asks for', () => {
    const { data, selection } = all()
    const result = matchJob(data, selection, 'FPGA engineer with VHDL, Verilog and QuestaSim')
    expect(result.suggested.projectIds[0]).toBe('cpu')
    expect(result.suggested.summaryId).toBe('sum-hw')
    expect(result.suggested.skillsId).toBe('sk-hw')
  })
  it('handles a job with no known skills', () => {
    const { data, selection } = all()
    const result = matchJob(data, selection, 'We want a kind person.')
    expect(result.keywords).toEqual([])
    expect(result.coverage).toBeNull()
    expect(result.suggested.projectIds).toEqual(selection.projectIds)
  })
})

describe('export', () => {
  it('writes readable text in the chosen order without LaTeX marks', () => {
    const { data, selection } = all()
    const text = toPlainText(data, { ...selection, sectionOrder: ['skills', 'experience'] })
    expect(text.indexOf('TECHNICAL SKILLS')).toBeLessThan(text.indexOf('EXPERIENCE'))
    expect(text).toContain('June 2022 – 2024')
    expect(text).not.toContain('PROJECTS')
  })
  it('hides contacts that are switched off', () => {
    const { data, selection } = all()
    expect(toMarkdown(data, { ...selection, contacts: ['email'] })).not.toContain('+20 100')
  })
})
