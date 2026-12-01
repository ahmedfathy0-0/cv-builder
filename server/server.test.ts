// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sampleData } from '../shared/fixtures.ts'
import { defaultSelection } from '../shared/selection.ts'
import { createApp } from './app.ts'
import { cleanText, escapeLatex, escapeUrl, generateLatex } from './latex.ts'

describe('latex', () => {
  it('escapes every special character', () => {
    expect(escapeLatex('50% & $5 #1 a_b {x} ~ ^ \\input')).toBe('50\\% \\& \\$5 \\#1 a\\_b \\{x\\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{}input')
  })
  it('keeps date dashes', () => {
    expect(escapeLatex('2022 -- 2024')).toBe('2022 -- 2024')
  })
  it('cannot break out of a link', () => {
    expect(escapeUrl('https://x.com/a}b\\c%20d#e')).toBe('https://x.com/a\\%7Db\\%5Cc\\%20d\\#e')
    expect(escapeUrl('javascript:alert(1)')).toBe('')
  })
  it('replaces symbols LaTeX cannot print and reports what it dropped', () => {
    expect(cleanText('a → b ≥ 3 🚀')).toEqual({ text: 'a -> b >= 3 ', dropped: ['🚀'] })
  })
  it('never lets CV text run commands', () => {
    const data = sampleData()
    data.projects[0]!.name = '\\input{/etc/passwd}'
    expect(generateLatex(data, defaultSelection(data)).latex).not.toContain('\\input{/etc')
  })
  it('leaves out contacts that are switched off', () => {
    const data = sampleData()
    expect(generateLatex(data, { ...defaultSelection(data), contacts: ['email'] }).latex).not.toContain('+20 100')
  })
  it('only accepts a real color as accent', () => {
    const data = sampleData()
    expect(generateLatex(data, { ...defaultSelection(data), template: 'modern', accent: '}\\input{x}' }).latex).not.toContain('\\input{x}')
  })
})

describe('api', () => {
  let dir: string
  let base: string
  let close: () => void
  const json = (method: string, body?: unknown, headers = {}) => ({ method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetch(base + path, init)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: any = await res.json().catch(() => null)
    return { status: res.status, body }
  }

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'cv-test-'))
    writeFileSync(join(dir, 'db.json'), JSON.stringify(sampleData()))
    const app = createApp({ dbPath: join(dir, 'db.json'), dataDir: join(dir, 'data') })
    const server = app.listen(0, '127.0.0.1')
    await new Promise((r) => server.once('listening', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    close = () => server.close()
  })
  afterEach(() => { close(); rmSync(dir, { recursive: true, force: true }) })
  const stored = () => JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))

  it('adds, changes, reorders and deletes an entry', async () => {
    const { body, status } = await call('/api/data/projects', json('POST', { ...sampleData().projects[0], id: undefined, name: 'New' }))
    expect(status).toBe(201)
    await call(`/api/data/projects/${body.id}`, json('PUT', { ...body, name: 'Renamed' }))
    expect(stored().projects.at(-1).name).toBe('Renamed')
    await call('/api/data/projects/order', json('PUT', { ids: [body.id, 'vision', 'cpu', 'shop'] }))
    expect(stored().projects.map((p: { id: string }) => p.id)).toEqual([body.id, 'vision', 'cpu', 'shop'])
    await call(`/api/data/projects/${body.id}`, { method: 'DELETE' })
    expect(stored().projects).toHaveLength(3)
  })
  it('refuses an order that would lose entries', async () => {
    expect((await call('/api/data/projects/order', json('PUT', { ids: ['cpu'] }))).status).toBe(400)
    expect(stored().projects).toHaveLength(3)
  })
  it('rejects bad data with a readable message and saves nothing', async () => {
    const { status, body } = await call('/api/data/projects', json('POST', { name: 5 }))
    expect(status).toBe(400)
    expect(body.error).toMatch(/name/)
    expect(stored().projects).toHaveLength(3)
  })
  it('rejects unknown sections, including inherited names', async () => {
    for (const name of ['nope', '__proto__', 'constructor']) expect((await call(`/api/data/${name}`, json('POST', {}))).status).toBe(404)
  })
  it('answers malformed JSON with 400', async () => {
    expect((await call('/api/data/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' })).status).toBe(400)
  })
  it('blocks other websites', async () => {
    expect((await call('/api/data', { headers: { Origin: 'https://evil.example' } })).status).toBe(403)
    expect((await call('/api/data', { headers: { Origin: 'http://localhost:5173' } })).status).toBe(200)
  })
  it('does not serve files outside the PDF folder', async () => {
    for (const path of ['/api/pdf/..%2F..%2Fdb.json', '/api/pdf/%2Fetc%2Fpasswd', '/api/pdf/db.json']) expect((await call(path)).status).toBe(404)
  })
  it('keeps a backup before each change and can restore it', async () => {
    await call('/api/data/projects/cpu', { method: 'DELETE' })
    const backups = (await call('/api/backups')).body
    expect(backups).toHaveLength(1)
    await call(`/api/backups/${backups[0].id}/restore`, { method: 'POST' })
    expect(stored().projects).toHaveLength(3)
  })
  it('does not lose changes made at the same time', async () => {
    await Promise.all(Array.from({ length: 12 }, (_, i) => call('/api/data/summaries', json('POST', { variant: `v${i}`, content: 'x' }))))
    expect(stored().summaries).toHaveLength(14)
  })
  it('imports a full backup and refuses a broken one', async () => {
    const data = sampleData()
    data.personalInfo.name = 'Imported'
    expect((await call('/api/import', json('POST', data))).status).toBe(200)
    expect(stored().personalInfo.name).toBe('Imported')
    expect((await call('/api/import', json('POST', { personalInfo: {} }))).status).toBe(400)
    expect(stored().personalInfo.name).toBe('Imported')
  })
  it('reports a damaged database instead of overwriting it', async () => {
    writeFileSync(join(dir, 'db.json'), '{broken')
    expect((await call('/api/data')).status).toBe(500)
    expect((await call('/api/data/summaries', json('POST', { variant: 'a', content: 'b' }))).status).toBe(500)
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe('{broken')
  })
  it('starts with exactly one version, however many pages open at once', async () => {
    const opened = await Promise.all(Array.from({ length: 5 }, () => call('/api/workspace')))
    expect(opened.map(({ body }) => body.versions.length)).toEqual([1, 1, 1, 1, 1])
    expect(new Set(opened.map(({ body }) => body.activeVersionId)).size).toBe(1)
  })
  it('stores versions and applications', async () => {
    const version = (await call('/api/versions', json('POST', { name: 'Hardware', selection: defaultSelection(sampleData()) }))).body
    const job = (await call('/api/applications', json('POST', { company: 'Acme', role: 'Engineer', versionId: version.id }))).body
    expect(job.status).toBe('saved')
    expect((await call(`/api/applications/${job.id}`, json('PUT', { status: 'flying' }))).status).toBe(400)
    await call(`/api/versions/${version.id}`, { method: 'DELETE' })
    const workspace = (await call('/api/workspace')).body
    expect(workspace.versions.some((v: { id: string }) => v.id === version.id)).toBe(false)
    expect(workspace.applications[0].versionId).toBeNull()
  })
  it('compiles a PDF, counts pages and reuses the result', async () => {
    const selection = defaultSelection(sampleData())
    const first = await call('/api/compile', json('POST', { selection }))
    expect(first.status).toBe(200)
    expect(first.body.pages).toBe(1)
    expect((await call('/api/compile', json('POST', { selection }))).body.hash).toBe(first.body.hash)
    expect(readdirSync(join(dir, 'data', 'pdf')).filter((name) => name.endsWith('.pdf'))).toHaveLength(1)
    const pdf = await fetch(`${base}/api/pdf/${first.body.hash}.pdf`)
    expect(pdf.headers.get('content-type')).toContain('application/pdf')
  }, 40000)
  it('compiles every template with awkward characters', async () => {
    const data = sampleData()
    data.projects[0]!.items[0]!.description = '100% of $5 & C# a_b {x} ~ ^ \\ “quoted” — 16×16 → done 🚀 <tag>'
    await call('/api/import', json('POST', data))
    for (const template of ['classic', 'modern', 'editorial'] as const) {
      const { status, body } = await call('/api/compile', json('POST', { selection: { ...defaultSelection(data), template } }))
      expect([template, status, body.pages]).toEqual([template, 200, 1])
      expect(body.warnings.join()).toContain('🚀')
    }
  }, 60000)
  it('fits a long CV onto one page when it can', async () => {
    const data = sampleData()
    data.projects = Array.from({ length: 6 }, (_, i) => ({ ...data.projects[0]!, id: `p${i}`, items: Array.from({ length: 4 }, (_, j) => ({ title: `T${j}`, description: 'Built a service with a fairly long description that wraps over more than a single line of the page, for 20 users.' })) }))
    await call('/api/import', json('POST', data))
    const selection = { ...defaultSelection(data), projectIds: data.projects.map((p) => p.id), density: 'roomy' as const }
    expect((await call('/api/compile', json('POST', { selection }))).body.pages).toBe(2)
    const fit = (await call('/api/fit', json('POST', { selection }))).body
    expect(fit.pages).toBe(1)
    expect(fit.density).not.toBe('roomy')
  }, 60000)
})
