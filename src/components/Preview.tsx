import { lazy, Suspense, useState } from 'react'
import { useStudio } from '../studio'

const PdfPages = lazy(() => import('./PdfPages'))

export function Preview() {
  const { result, compiling, compileError, fit, version } = useStudio()
  const [zoom, setZoom] = useState(1)
  const [fitting, setFitting] = useState(false)

  async function onFit() {
    setFitting(true)
    await fit()
    setFitting(false)
  }

  return (
    <section className="preview" aria-label="Preview">
      <div className="preview-bar">
        {result && <span className={result.pages === 1 ? 'pill good' : 'pill warn'}>{result.pages === 1 ? '1 page' : `${result.pages} pages`}</span>}
        {result && result.pages > 1 && <button className="ghost fit" disabled={fitting} onClick={() => void onFit()}>{fitting ? 'Fitting…' : 'Fit to one page'}</button>}
        <span className="muted grow" aria-live="polite">{compiling ? 'Updating…' : ''}</span>
        <button className="ghost" aria-label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom(Math.round((zoom - 0.2) * 10) / 10)}>−</button>
        <span className="zoom">{Math.round(zoom * 100)}%</span>
        <button className="ghost" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(Math.round((zoom + 0.2) * 10) / 10)}>+</button>
        {result && <a className="ghost" href={`/api/pdf/${result.hash}.pdf`} target="_blank" rel="noreferrer">Open</a>}
      </div>
      {compileError && <p className="notice error" role="alert">{compileError}</p>}
      {result?.warnings.map((warning) => <p key={warning} className="notice">{warning}</p>)}
      <div className={compiling ? 'sheet busy' : 'sheet'} aria-label={`Preview of ${version.name}`}>
        {result
          ? <Suspense fallback={<p className="muted">Opening the preview…</p>}><PdfPages hash={result.hash} zoom={zoom} /></Suspense>
          : !compileError && <p className="muted">Making your PDF…</p>}
      </div>
    </section>
  )
}
