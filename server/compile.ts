import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HttpError } from './errors.ts'

const TIMEOUT = 30_000
const KEEP = 60

interface Built { hash: string; pages: number; warnings: string[] }

function pdflatex(cwd: string): Promise<{ code: number | null; timedOut: boolean }> {
  return new Promise((resolve, reject) => {
    // Paranoid file access and no shell: CV text can never read files or run commands.
    const child = spawn('pdflatex', ['-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', 'resume.tex'], {
      cwd, stdio: 'ignore', env: { ...process.env, openin_any: 'p', openout_any: 'p' },
    })
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL') }, TIMEOUT)
    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      reject(error.code === 'ENOENT' ? new HttpError(503, 'pdflatex isn’t installed. Install TeX Live to make PDFs.') : error)
    })
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, timedOut }) })
  })
}

/** Turns LaTeX into PDFs, one at a time, and remembers the results. */
export function createCompiler(pdfDir: string) {
  const running = new Map<string, Promise<Built>>()
  let queue: Promise<unknown> = Promise.resolve()

  async function build(hash: string, latex: string): Promise<Built> {
    await mkdir(pdfDir, { recursive: true })
    const target = join(pdfDir, `${hash}.pdf`)
    const meta = join(pdfDir, `.${hash}.json`)
    try {
      const known = JSON.parse(await readFile(meta, 'utf8')) as { pages: number }
      await utimes(target, new Date(), new Date())
      return { hash, pages: known.pages, warnings: [] }
    } catch {
      // Not built yet.
    }
    const dir = await mkdtemp(join(tmpdir(), 'cv-builder-'))
    try {
      await writeFile(join(dir, 'resume.tex'), latex)
      const { code, timedOut } = await pdflatex(dir)
      if (timedOut) throw new HttpError(422, 'Making the PDF took too long and was stopped.')
      const log = await readFile(join(dir, 'resume.log'), 'latin1').catch(() => '')
      const pages = Number(/Output written on resume\.pdf \((\d+) page/.exec(log)?.[1] ?? 0)
      if (code !== 0 || !pages) {
        const reason = /^! (.+)$/m.exec(log)?.[1] ?? 'unknown reason'
        throw new HttpError(422, `The PDF couldn’t be made: ${reason}`)
      }
      await copyFile(join(dir, 'resume.pdf'), `${target}.tmp`)
      await rename(`${target}.tmp`, target)
      await writeFile(meta, JSON.stringify({ pages }))
      await prune()
      return { hash, pages, warnings: [] }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }

  async function prune() {
    const names = (await readdir(pdfDir)).filter((name) => /^[0-9a-f]{40}\.pdf$/.test(name))
    if (names.length <= KEEP) return
    const dated = await Promise.all(names.map(async (name) => ({ name, time: (await stat(join(pdfDir, name))).mtimeMs })))
    dated.sort((a, b) => b.time - a.time)
    for (const { name } of dated.slice(KEEP)) {
      await rm(join(pdfDir, name), { force: true })
      await rm(join(pdfDir, `.${name.replace('.pdf', '.json')}`), { force: true })
    }
  }

  function compile(latex: string): Promise<Built> {
    const hash = createHash('sha1').update(latex).digest('hex')
    const current = running.get(hash)
    if (current) return current
    const job = queue.then(() => build(hash, latex))
    queue = job.catch(() => {})
    running.set(hash, job)
    job.finally(() => running.delete(hash)).catch(() => {})
    return job
  }

  async function pdfPath(hash: string): Promise<string | null> {
    if (!/^[0-9a-f]{40}$/.test(hash)) return null
    const path = join(pdfDir, `${hash}.pdf`)
    return access(path).then(() => path, () => null)
  }

  return { compile, pdfPath }
}
