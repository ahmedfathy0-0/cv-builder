import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyze } from '../shared/analysis.ts'
import { normalizeSelection } from '../shared/selection.ts'
import type { CompileResult, ResumeData, Selection, Version, Workspace } from '../shared/types.ts'
import { api } from './api'
import { EntryEditor } from './components/EntryEditor'
import { Palette } from './components/Palette'
import { Preview } from './components/Preview'
import { Toasts } from './components/Toasts'
import { TopBar } from './components/TopBar'
import { StudioContext, VIEWS, type Editing, type Studio, type Toast, type View } from './studio'
import { Applications } from './views/Applications'
import { Content } from './views/Content'
import { DataView } from './views/DataView'
import { Design } from './views/Design'
import { JobMatch } from './views/JobMatch'
import { Suggestions } from './views/Suggestions'

const PAGES: Record<View, () => React.ReactNode> = { content: Content, design: Design, suggestions: Suggestions, match: JobMatch, applications: Applications, data: DataView }
const SAVE_DELAY = 400
const COMPILE_DELAY = 450

const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

export default function App() {
  const [data, setData] = useState<ResumeData | null>(null)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [version, setVersion] = useState<Version | null>(null)
  const [failure, setFailure] = useState('')
  const [attempt, setAttempt] = useState(0)

  // First load.
  useEffect(() => {
    let current = true
    async function load() {
      try {
        const [loaded, space] = await Promise.all([api<ResumeData>('/data'), api<Workspace>('/workspace')])
        if (!current) return
        setData(loaded)
        setWorkspace(space)
        setVersion(space.versions.find((item) => item.id === space.activeVersionId) ?? space.versions[0]!)
        setFailure('')
      } catch (error) {
        if (current) setFailure(message(error))
      }
    }
    void load()
    return () => { current = false }
  }, [attempt])

  if (failure) {
    return (
      <main className="center">
        <h1>CV Builder</h1>
        <p>{failure}</p>
        <p className="muted">Start everything with <code>npm run dev</code>, then try again.</p>
        <button className="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
      </main>
    )
  }
  if (!data || !workspace || !version) return <main className="center"><p className="muted">Loading your CV…</p></main>
  return <Workbench data={data} setData={setData} workspace={workspace} setWorkspace={setWorkspace} version={version} setVersion={setVersion} />
}

interface Props {
  data: ResumeData
  setData: (data: ResumeData) => void
  workspace: Workspace
  setWorkspace: (workspace: Workspace) => void
  version: Version
  setVersion: React.Dispatch<React.SetStateAction<Version | null>>
}

function Workbench({ data, setData, workspace, setWorkspace, version, setVersion }: Props) {
  const [view, setView] = useState<View>('content')
  const [editing, edit] = useState<Editing>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [palette, setPalette] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [saved, setSaved] = useState(true)
  const [result, setResult] = useState<CompileResult | null>(null)
  const [compiling, setCompiling] = useState(false)
  const [compileError, setCompileError] = useState('')
  const pending = useRef<{ id: string; selection: Selection; timer: ReturnType<typeof setTimeout> } | null>(null)
  const nextToast = useRef(1)

  const selection = useMemo(() => normalizeSelection(version.selection, data), [version.selection, data])
  const analysis = useMemo(() => analyze(data, selection), [data, selection])

  const toast = useCallback<Studio['toast']>((text, kind = 'ok', action) => {
    const id = nextToast.current++
    setToasts((list) => [...list.slice(-2), { id, text, kind, action }])
    setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), action ? 8000 : 4500)
  }, [])

  const reload = useCallback(async () => {
    const [loaded, space] = await Promise.all([api<ResumeData>('/data'), api<Workspace>('/workspace')])
    setData(loaded)
    setWorkspace(space)
    setVersion((current) => current && { ...current, name: space.versions.find((item) => item.id === current.id)?.name ?? current.name })
  }, [setData, setWorkspace, setVersion])

  const flush = useCallback(async () => {
    const waiting = pending.current
    if (!waiting) return
    clearTimeout(waiting.timer)
    pending.current = null
    try {
      await api(`/versions/${waiting.id}`, 'PUT', { selection: waiting.selection })
      if (!pending.current) setSaved(true)
    } catch (error) {
      toast(`Your choices weren’t saved. ${message(error)}`, 'error')
    }
  }, [toast])

  const patch = useCallback((change: Partial<Selection>) => {
    const next = { ...selection, ...pending.current?.selection, ...change }
    if (pending.current) clearTimeout(pending.current.timer)
    setSaved(false)
    setVersion((current) => current && { ...current, selection: next })
    pending.current = { id: version.id, selection: next, timer: setTimeout(() => void flush(), SAVE_DELAY) }
  }, [selection, version.id, flush, setVersion])

  const run = useCallback<Studio['run']>(async (work, done, undo) => {
    try {
      await flush()
      await work()
      await reload()
      if (done) toast(done, 'ok', undo && { label: 'Undo', run: () => void run(undo, 'Undone.') })
      return true
    } catch (error) {
      toast(message(error), 'error')
      return false
    }
  }, [flush, reload, toast])

  const switchVersion = useCallback(async (id: string) => {
    const next = workspace.versions.find((item) => item.id === id)
    if (!next) return
    await flush()
    const space = await api<Workspace>('/workspace')
    setWorkspace(space)
    setVersion(space.versions.find((item) => item.id === id) ?? next)
    await api(`/versions/${id}/activate`, 'POST').catch(() => {})
  }, [workspace.versions, flush, setVersion, setWorkspace])

  const createVersion = useCallback(async (name: string, chosen: Selection) => {
    await run(async () => setVersion(await api<Version>('/versions', 'POST', { name, selection: chosen })), `“${name}” created.`)
  }, [run, setVersion])

  // Live preview: make the PDF shortly after the last change, and ignore answers that arrive late.
  useEffect(() => {
    let current = true
    const timer = setTimeout(async () => {
      setCompiling(true)
      try {
        const compiled = await api<CompileResult>('/compile', 'POST', { selection })
        if (!current) return
        setResult(compiled)
        setCompileError('')
      } catch (error) {
        if (current) setCompileError(message(error))
      } finally {
        if (current) setCompiling(false)
      }
    }, COMPILE_DELAY)
    return () => { current = false; clearTimeout(timer) }
  }, [selection, data])

  const fit = useCallback(async () => {
    try {
      const fitted = await api<CompileResult>('/fit', 'POST', { selection })
      patch({ density: fitted.density })
      if (fitted.pages === 1) toast('Fits on one page.')
      else toast(`Still ${fitted.pages} pages at the tightest spacing. Leave out a project or shorten some points.`, 'error')
    } catch (error) {
      toast(message(error), 'error')
    }
  }, [selection, patch, toast])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette((open) => !open)
      }
    }
    const onLeave = (event: BeforeUnloadEvent) => { if (pending.current) event.preventDefault() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [])

  const studio: Studio = { data, workspace, version, selection, analysis, saved, view, setView, patch, run, toast, editing, edit, result, compiling, compileError, fit, switchVersion, createVersion }
  const Page = PAGES[view]
  const urgent = analysis.issues.filter((issue) => issue.severity === 'fix').length

  return (
    <StudioContext.Provider value={studio}>
      <div className={`app ${showPreview ? 'show-preview' : ''} ${view === 'applications' || view === 'data' ? 'full' : ''}`}>
        <TopBar onPalette={() => setPalette(true)} />
        <nav className="side" aria-label="Sections">
          {VIEWS.map((item) => (
            <button key={item.id} aria-current={view === item.id ? 'page' : undefined} onClick={() => { setView(item.id); setShowPreview(false) }}>
              {item.label}
              {item.id === 'suggestions' && analysis.issues.length > 0 && <span className={urgent ? 'count urgent' : 'count'}>{analysis.issues.length}</span>}
            </button>
          ))}
          <button className="only-narrow" aria-current={showPreview ? 'page' : undefined} onClick={() => setShowPreview(!showPreview)}>Preview</button>
        </nav>
        <main className="panel" key={view}><Page /></main>
        <Preview />
      </div>
      {editing && <EntryEditor key={JSON.stringify(editing)} editing={editing} />}
      {palette && <Palette onClose={() => setPalette(false)} />}
      <Toasts toasts={toasts} onClose={(id) => setToasts((list) => list.filter((item) => item.id !== id))} />
    </StudioContext.Provider>
  )
}
