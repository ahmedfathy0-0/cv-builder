import { spawn } from 'node:child_process'
import { join } from 'node:path'

/**
 * Starts the API and the web app together, and stops both when either ends.
 * `--watch` follows imported code only, so saving CV data does not restart the API.
 */
const root = join(import.meta.dirname, '..')
const children = [
  spawn(process.execPath, ['--watch', 'server/index.ts'], { cwd: root, stdio: 'inherit' }),
  spawn(process.execPath, [join('node_modules', 'vite', 'bin', 'vite.js')], { cwd: root, stdio: 'inherit' }),
]
const stop = () => { children.forEach((child) => child.kill()); process.exit() }
children.forEach((child) => child.on('exit', stop))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
