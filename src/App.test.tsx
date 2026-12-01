import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleData } from '../shared/fixtures.ts'
import { defaultSelection } from '../shared/selection.ts'
import type { ResumeData, Workspace } from '../shared/types.ts'
import App from './App'

vi.mock('./components/PdfPages', () => ({ default: ({ hash }: { hash: string }) => <div>Pages of {hash}</div> }))

let data: ResumeData
let workspace: Workspace
let calls: { method: string; path: string; body: never }[]

/** Stands in for the backend, which has its own tests. */
function backend(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const path = String(input)
  const method = init?.method ?? 'GET'
  const body = init?.body ? JSON.parse(String(init.body)) : undefined
  calls.push({ method, path, body: body as never })
  const reply = (value: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(value), { status }))
  if (path === '/api/data') return reply(data)
  if (path === '/api/workspace') return reply(workspace)
  if (path === '/api/compile') return reply({ hash: 'abc', pages: 2, warnings: [], density: 'normal' })
  if (path === '/api/fit') return reply({ hash: 'def', pages: 1, warnings: [], density: 'compact' })
  if (path === '/api/backups') return reply([])
  const version = /^\/api\/versions\/(.+)$/.exec(path)
  if (version && method === 'PUT') {
    workspace.versions = workspace.versions.map((v) => (v.id === version[1] ? { ...v, ...body } : v))
    return reply(workspace.versions[0])
  }
  const entry = /^\/api\/data\/projects\/(.+)$/.exec(path)
  if (entry && method === 'PUT') {
    data = { ...data, projects: data.projects.map((p) => (p.id === entry[1] ? { ...p, ...body } : p)) }
    return reply({})
  }
  if (path === '/api/applications' && method === 'POST') {
    const job = { id: 'job', company: '', role: '', link: '', status: 'saved', date: '2026-12-02', notes: '', versionId: null, jobText: '', ...body }
    workspace.applications = [job]
    return reply(job, 201)
  }
  return reply({ error: 'unexpected ' + path }, 500)
}

beforeEach(() => {
  data = sampleData()
  workspace = { versions: [{ id: 'v1', name: 'Web CV', selection: defaultSelection(data), updatedAt: '' }], applications: [], activeVersionId: 'v1' }
  calls = []
  vi.stubGlobal('fetch', vi.fn(backend))
  localStorage.clear()
})

const open = async (view: string | RegExp) => {
  render(<App />)
  await userEvent.click(await screen.findByRole('button', { name: view }))
}

describe('App', () => {
  it('shows the active version and compiles it', async () => {
    render(<App />)
    expect(await screen.findByRole('combobox', { name: 'Version' })).toHaveDisplayValue('Web CV')
    expect(await screen.findByText('Pages of abc')).toBeInTheDocument()
    expect(screen.getByText('2 pages')).toBeInTheDocument()
  })

  it('removes a project from the CV and saves the version', async () => {
    render(<App />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Include CPU' }))
    await waitFor(() => expect(workspace.versions[0]!.selection.projectIds).toEqual(['shop', 'vision']), { timeout: 3000 })
  })

  it('fits the CV onto one page', async () => {
    render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: 'Fit to one page' }))
    await waitFor(() => expect(workspace.versions[0]!.selection.density).toBe('compact'), { timeout: 3000 })
  })

  it('applies a suggested fix', async () => {
    data.projects[0]!.items[0]!.description = 'Implementeed a store for 10 users.'
    await open(/^Suggestions/)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Apply fix' }))[0]!)
    await waitFor(() => expect(data.projects[0]!.items[0]!.description).toBe('Implemented a store for 10 users.'))
  })

  it('matches a job and applies the suggested version', async () => {
    await open('Job match')
    await userEvent.type(screen.getByLabelText('Job description'), 'We need Kubernetes and Python with OpenCV')
    expect(await screen.findByText('Kubernetes')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Use this selection' }))
    await waitFor(() => expect(workspace.versions[0]!.selection.projectIds[0]).toBe('vision'), { timeout: 3000 })
  })

  it('adds an application', async () => {
    await open('Applications')
    await userEvent.type(screen.getByLabelText('Company'), 'Acme')
    await userEvent.type(screen.getByLabelText('Role'), 'Engineer')
    await userEvent.click(screen.getByRole('button', { name: 'Add application' }))
    expect(await within(screen.getByRole('region', { name: 'Saved' })).findByText('Acme')).toBeInTheDocument()
  })

  it('opens the command palette from the keyboard and runs a command', async () => {
    render(<App />)
    await screen.findByText('Pages of abc')
    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(screen.getByRole('combobox', { name: 'Search commands' }), 'job{Enter}')
    expect(screen.getByLabelText('Job description')).toBeInTheDocument()
  })

  it('says so when the backend is off', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('failed'))))
    render(<App />)
    expect(await screen.findByText(/backend isn’t running/i)).toBeInTheDocument()
  })
})
