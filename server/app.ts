import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import { defaultSelection, normalizeSelection } from '../shared/selection.ts'
import { DENSITIES, type CompileResult, type Selection, type Version, type Workspace } from '../shared/types.ts'
import { createCompiler } from './compile.ts'
import { HttpError } from './errors.ts'
import { generateLatex } from './latex.ts'
import { checkLinks } from './links.ts'
import { createStore } from './store.ts'
import { isList, parseApplication, parseData, parseEntry, parseFixed, parseWorkspace } from './validate.ts'

interface Options { dbPath: string; dataDir: string; webDir?: string }

const LOCAL = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/

export function createApp({ dbPath, dataDir, webDir }: Options) {
  const app = express()
  const db = createStore(dbPath, parseData, { backups: join(dataDir, 'backups') })
  const workspace = createStore<Workspace>(join(dataDir, 'workspace.json'), parseWorkspace, { initial: () => ({ versions: [], applications: [], activeVersionId: null }) })
  const compiler = createCompiler(join(dataDir, 'pdf'))

  app.disable('x-powered-by')

  // This is a personal tool with personal data: only pages from this computer may use it.
  app.use((req, _res, next) => {
    const origin = req.headers.origin
    let originHost = ''
    try {
      originHost = origin ? new URL(origin).host : ''
    } catch {
      throw new HttpError(403, 'Not allowed from this page.')
    }
    if (!LOCAL.test(req.headers.host ?? '') || (origin && !LOCAL.test(originHost))) throw new HttpError(403, 'Not allowed from this page.')
    next()
  })
  app.use(express.json({ limit: '2mb' }))

  const param = (req: Request, name: string) => String(req.params[name])
  const findIndex = <T extends { id: string }>(items: T[], id: string) => {
    const index = items.findIndex((item) => item.id === id)
    if (index < 0) throw new HttpError(404, 'That entry doesn’t exist.')
    return index
  }
  const listName = (req: Request) => {
    const name = param(req, 'section')
    if (!isList(name)) throw new HttpError(404, 'That section doesn’t exist.')
    return name
  }

  // CV data
  app.get('/api/data', async (_req, res) => void res.json(await db.read()))

  app.put('/api/data/:section', async (req, res) => {
    const name = param(req, 'section')
    if (name !== 'personalInfo' && name !== 'education') throw new HttpError(404, 'That section doesn’t exist.')
    res.json(await db.update((data) => {
      const value = parseFixed(name, { ...data[name], ...req.body })
      Object.assign(data, { [name]: value })
      return value
    }))
  })

  app.post('/api/data/:section', async (req, res) => {
    const name = listName(req)
    const entry = parseEntry(name, req.body)
    await db.update((data) => {
      const items = data[name] as { id: string }[]
      if (items.some((item) => item.id === entry.id)) throw new HttpError(409, 'An entry with that id already exists.')
      items.push(entry)
    })
    res.status(201).json(entry)
  })

  app.put('/api/data/:section/order', async (req, res) => {
    const name = listName(req)
    const ids: unknown = req.body?.ids
    res.json(await db.update((data) => {
      const items = data[name] as { id: string }[]
      if (!Array.isArray(ids) || ids.length !== items.length || new Set(ids).size !== items.length) throw new HttpError(400, 'The new order must list every entry once.')
      const ordered = ids.map((id) => items[findIndex(items, String(id))]!)
      Object.assign(data, { [name]: ordered })
      return ids
    }))
  })

  app.put('/api/data/:section/:id', async (req, res) => {
    const name = listName(req)
    const id = param(req, 'id')
    res.json(await db.update((data) => {
      const items = data[name] as { id: string }[]
      const index = findIndex(items, id)
      const entry = parseEntry(name, { ...items[index], ...req.body }, id)
      items[index] = entry
      return entry
    }))
  })

  app.delete('/api/data/:section/:id', async (req, res) => {
    const name = listName(req)
    res.json(await db.update((data) => {
      const items = data[name] as { id: string }[]
      return items.splice(findIndex(items, param(req, 'id')), 1)[0]
    }))
  })

  // Backups and moving data in and out
  app.get('/api/backups', async (_req, res) => void res.json((await db.backups()).map((id) => ({ id, date: id.replace(/^(.{10}T\d\d)-(\d\d)-(\d\d)-(\d{3})Z.*$/, '$1:$2:$3.$4Z') }))))
  app.post('/api/backups/:id/restore', async (req, res) => void res.json(await db.replace(await db.readBackup(param(req, 'id')))))
  app.post('/api/import', async (req, res) => void res.json(await db.replace(req.body)))

  // Saved versions and job applications
  app.get('/api/workspace', async (_req, res) => {
    const current = await workspace.read()
    if (current.versions.length) return void res.json(current)
    const selection = defaultSelection(await db.read())
    res.json(await workspace.update((value) => {
      // Checked again here, because updates run one at a time.
      if (!value.versions.length) {
        const first: Version = { id: randomUUID(), name: 'Main CV', selection, updatedAt: new Date().toISOString() }
        value.versions.push(first)
        value.activeVersionId = first.id
      }
      return value
    }))
  })

  const version = async (body: unknown, existing?: Version): Promise<Version> => {
    const raw = (body ?? {}) as { name?: unknown; selection?: unknown }
    const name = String(raw.name ?? existing?.name ?? '').trim().slice(0, 80)
    if (!name) throw new HttpError(400, 'Give the version a name.')
    return { id: existing?.id ?? randomUUID(), name, selection: normalizeSelection(raw.selection ?? existing?.selection, await db.read()), updatedAt: new Date().toISOString() }
  }
  app.post('/api/versions', async (req, res) => {
    const created = await version(req.body)
    await workspace.update((value) => { value.versions.push(created); value.activeVersionId = created.id })
    res.status(201).json(created)
  })
  app.put('/api/versions/:id', async (req, res) => {
    const current = (await workspace.read()).versions
    const changed = await version(req.body, current[findIndex(current, param(req, 'id'))])
    await workspace.update((value) => { value.versions[findIndex(value.versions, changed.id)] = changed })
    res.json(changed)
  })
  app.post('/api/versions/:id/activate', async (req, res) => {
    const id = param(req, 'id')
    await workspace.update((value) => { findIndex(value.versions, id); value.activeVersionId = id })
    res.json({ id })
  })
  app.delete('/api/versions/:id', async (req, res) => {
    const id = param(req, 'id')
    await workspace.update((value) => {
      value.versions.splice(findIndex(value.versions, id), 1)
      for (const job of value.applications) if (job.versionId === id) job.versionId = null
      if (value.activeVersionId === id) value.activeVersionId = value.versions[0]?.id ?? null
    })
    res.json({ id })
  })
  app.post('/api/applications', async (req, res) => {
    const created = parseApplication(req.body)
    await workspace.update((value) => void value.applications.unshift(created))
    res.status(201).json(created)
  })
  app.put('/api/applications/:id', async (req, res) => {
    res.json(await workspace.update((value) => {
      const index = findIndex(value.applications, param(req, 'id'))
      return (value.applications[index] = parseApplication(req.body, value.applications[index]))
    }))
  })
  app.delete('/api/applications/:id', async (req, res) => {
    res.json(await workspace.update((value) => value.applications.splice(findIndex(value.applications, param(req, 'id')), 1)[0]))
  })

  // PDFs
  const compile = async (selection: Selection): Promise<CompileResult> => {
    const { latex, warnings } = generateLatex(await db.read(), selection)
    const built = await compiler.compile(latex)
    return { hash: built.hash, pages: built.pages, warnings, density: selection.density }
  }
  const selectionFrom = async (req: Request) => normalizeSelection(req.body?.selection, await db.read())

  app.post('/api/compile', async (req, res) => void res.json(await compile(await selectionFrom(req))))
  app.post('/api/fit', async (req, res) => {
    const selection = await selectionFrom(req)
    let result: CompileResult | undefined
    for (const density of DENSITIES) {
      result = await compile({ ...selection, density })
      if (result.pages === 1) break
    }
    res.json(result)
  })
  app.post('/api/latex', async (req, res) => {
    res.json({ latex: generateLatex(await db.read(), await selectionFrom(req)).latex })
  })
  app.get('/api/pdf/:file', async (req, res) => {
    const path = await compiler.pdfPath(param(req, 'file').replace(/\.pdf$/, ''))
    if (!path) throw new HttpError(404, 'That PDF isn’t here any more.')
    const name = typeof req.query.name === 'string' ? req.query.name.replace(/[^\w .-]/g, '').trim().slice(0, 80) : ''
    if (name) res.attachment(`${name}.pdf`)
    res.type('application/pdf').sendFile(path, { dotfiles: 'allow' })
  })

  app.post('/api/links/check', async (_req, res) => void res.json(await checkLinks(await db.read())))

  app.use('/api', () => { throw new HttpError(404, 'Not found.') })
  if (webDir) {
    app.use(express.static(webDir))
    app.get(/.*/, (_req, res) => res.sendFile(join(webDir, 'index.html')))
  }

  app.use((error: Error & { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error)
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return void res.status(400).json({ error: 'That wasn’t valid JSON.' })
    if (error.type === 'entity.too.large') return void res.status(413).json({ error: 'That is too large.' })
    if (error instanceof URIError) return void res.status(404).json({ error: 'Not found.' })
    console.error(error)
    res.status(500).json({ error: 'Something went wrong on the server.' })
  })
  return app
}
