import { useEffect, useState } from 'react'
import { toMarkdown, toPlainText } from '../../shared/export.ts'
import { api, download } from '../api'
import { useStudio } from '../studio'
import { Modal } from './Modal'
import { Score } from './Score'

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'dark')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // The choice lasts for this visit only.
    }
  }, [theme])
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')] as const
}

export function TopBar({ onPalette }: { onPalette: () => void }) {
  const { data, workspace, version, selection, analysis, saved, result, compiling, run, toast, setView, switchVersion, createVersion } = useStudio()
  const [theme, toggleTheme] = useTheme()
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null)
  const [name, setName] = useState('')
  const [menu, setMenu] = useState(false)
  const file = `${data.personalInfo.name} ${version.name}`.replace(/[^\w .-]/g, '').trim()

  function ask(kind: 'new' | 'rename') {
    setName(kind === 'new' ? `${version.name} copy` : version.name)
    setNaming(kind)
  }

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault()
    const chosen = name.trim()
    if (!chosen) return
    if (naming === 'new') await createVersion(chosen, selection)
    else await run(() => api(`/versions/${version.id}`, 'PUT', { name: chosen }), 'Renamed.')
    setNaming(null)
  }

  async function remove() {
    const others = workspace.versions.filter((item) => item.id !== version.id)
    if (!others[0]) return toast('Keep at least one version.', 'error')
    const copy = { name: version.name, selection }
    await switchVersion(others[0].id)
    await run(() => api(`/versions/${version.id}`, 'DELETE'), `“${version.name}” deleted.`, () => api('/versions', 'POST', copy))
  }

  async function saveTex() {
    try {
      download(`${file}.tex`, (await api<{ latex: string }>('/latex', 'POST', { selection })).latex, 'application/x-tex')
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  return (
    <header className="top">
      <div className="brand">
        <svg viewBox="0 0 34 20" aria-hidden="true"><path d="M1 18H9V2H17V18H25V2H33" /></svg>
        <span>CV Builder</span>
      </div>
      <div className="version">
        <label className="sr-only" htmlFor="version">Version</label>
        <select id="version" value={version.id} onChange={(event) => void switchVersion(event.target.value)}>
          {workspace.versions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button className="ghost" onClick={() => ask('new')}>Duplicate</button>
        <button className="ghost" onClick={() => ask('rename')}>Rename</button>
        <button className="ghost" onClick={() => void remove()}>Delete</button>
        <span className="muted saved" aria-live="polite">{saved ? 'Saved' : 'Saving…'}</span>
      </div>
      <button className="score-button" onClick={() => setView('suggestions')} aria-label={`CV score ${analysis.score}. Open suggestions.`}><Score value={analysis.score} /></button>
      <button className="ghost search" onClick={onPalette}>Search <kbd>Ctrl K</kbd></button>
      <button className="ghost" onClick={toggleTheme}>{theme === 'dark' ? 'Light' : 'Dark'}</button>
      <div className="menu-wrap" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false) }} onKeyDown={(event) => event.key === 'Escape' && setMenu(false)}>
        <button className="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>Download</button>
        {menu && (
          <div className="menu" onClick={() => setMenu(false)}>
            {result && !compiling
              ? <a href={`/api/pdf/${result.hash}.pdf?name=${encodeURIComponent(file)}`}>PDF</a>
              : <span className="muted">PDF is being made…</span>}
            <button onClick={() => void saveTex()}>LaTeX source</button>
            <button onClick={() => download(`${file}.txt`, toPlainText(data, selection), 'text/plain')}>Plain text</button>
            <button onClick={() => download(`${file}.md`, toMarkdown(data, selection), 'text/markdown')}>Markdown</button>
          </div>
        )}
      </div>
      {naming && (
        <Modal label={naming === 'new' ? 'Duplicate version' : 'Rename version'} onClose={() => setNaming(null)}>
          <form onSubmit={(event) => void submit(event)}>
            <h2>{naming === 'new' ? 'Duplicate version' : 'Rename version'}</h2>
            <div className="field"><label htmlFor="version-name">Name</label><input id="version-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} autoFocus /></div>
            <div className="row-end"><button type="button" className="ghost" onClick={() => setNaming(null)}>Cancel</button><button className="button">{naming === 'new' ? 'Duplicate' : 'Rename'}</button></div>
          </form>
        </Modal>
      )}
    </header>
  )
}
