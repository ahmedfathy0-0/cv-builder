import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from './app.ts'

const here = import.meta.dirname
const webDir = join(here, '..', 'dist')
const port = Number(process.env.PORT ?? 3001)

const server = createApp({ dbPath: join(here, 'db.json'), dataDir: join(here, 'data'), webDir: existsSync(webDir) ? webDir : undefined })
  .listen(port, '127.0.0.1', () => console.log(`CV Builder API: http://127.0.0.1:${port}`))

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Stop the other server, or set PORT.` : error)
  process.exit(1)
})
