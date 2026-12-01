import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useRef } from 'react'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Draws a PDF's pages. The old pages stay until the new ones are ready, so the preview never flickers. */
export default function PdfPages({ hash, zoom }: { hash: string; zoom: number }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    const loading = pdfjs.getDocument({ url: `/api/pdf/${hash}.pdf` })
    async function draw() {
      const pdf = await loading.promise
      const width = (box.current?.clientWidth ?? 600) * zoom
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const pages: HTMLCanvasElement[] = []
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n)
        const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        canvas.style.width = `${width}px`
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', `CV page ${n} of ${pdf.numPages}`)
        await page.render({ canvas, viewport }).promise
        if (!current) return
        pages.push(canvas)
      }
      if (current) box.current?.replaceChildren(...pages)
    }
    draw().catch(() => {})
    return () => { current = false; void loading.destroy() }
  }, [hash, zoom])

  return <div className="pages" ref={box} />
}
