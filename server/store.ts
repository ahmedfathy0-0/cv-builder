import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { HttpError } from './errors.ts'

const KEEP = 40
const BACKUP_ID = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(?:-\d+)?$/

/** A JSON file that is written whole or not at all. Changes run one after another. */
export function createStore<T>(path: string, parse: (value: unknown) => T, options: { backups?: string; initial?: () => T } = {}) {
  let queue: Promise<unknown> = Promise.resolve()

  async function readText(): Promise<string | null> {
    try {
      return await readFile(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  async function read(): Promise<T> {
    const text = await readText()
    if (text === null) {
      if (options.initial) return options.initial()
      throw new HttpError(500, `${path} is missing. Restore a backup or import your data.`)
    }
    try {
      return parse(JSON.parse(text))
    } catch (error) {
      throw new HttpError(500, `${path} is damaged (${(error as Error).message}). Nothing was changed.`)
    }
  }

  async function backup() {
    if (!options.backups) return
    const text = await readText()
    if (text === null) return
    await mkdir(options.backups, { recursive: true })
    const names = (await readdir(options.backups)).filter((name) => BACKUP_ID.test(name.replace('.json', ''))).sort()
    const base = new Date().toISOString().replace(/[:.]/g, '-')
    let id = base
    for (let n = 1; names.includes(`${id}.json`); n++) id = `${base}-${n}`
    await writeFile(join(options.backups, `${id}.json`), text)
    for (const name of names.slice(0, Math.max(0, names.length + 1 - KEEP))) await rm(join(options.backups, name), { force: true })
  }

  async function write(value: T) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(`${path}.tmp`, JSON.stringify(value, null, 2) + '\n')
    await rename(`${path}.tmp`, path)
  }

  function locked<R>(work: () => Promise<R>): Promise<R> {
    const job = queue.then(work)
    queue = job.catch(() => {})
    return job
  }

  return {
    read,
    /** Reads, changes a copy, then saves it. Throwing inside `change` saves nothing. */
    update: <R>(change: (value: T) => R): Promise<R> => locked(async () => {
      const value = await read()
      const result = change(value)
      const checked = parse(value)
      await backup()
      await write(checked)
      return result
    }),
    replace: (value: unknown): Promise<T> => locked(async () => {
      const checked = parse(value)
      await backup()
      await write(checked)
      return checked
    }),
    async backups(): Promise<string[]> {
      if (!options.backups) return []
      const names = await readdir(options.backups).catch(() => [])
      return names.map((name) => name.replace('.json', '')).filter((id) => BACKUP_ID.test(id)).sort().reverse()
    },
    async readBackup(id: string): Promise<unknown> {
      if (!options.backups || !BACKUP_ID.test(id)) throw new HttpError(404, 'That backup doesn’t exist.')
      const text = await readFile(join(options.backups, `${id}.json`), 'utf8').catch(() => null)
      if (text === null) throw new HttpError(404, 'That backup doesn’t exist.')
      try {
        return JSON.parse(text)
      } catch {
        throw new HttpError(422, 'That backup is damaged.')
      }
    },
  }
}
