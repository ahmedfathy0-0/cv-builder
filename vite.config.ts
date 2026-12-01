import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const api = `http://127.0.0.1:${process.env.PORT ?? 3001}`

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: Number(process.env.WEB_PORT ?? 5173), proxy: { '/api': api }, watch: { ignored: ['**/server/**'] } },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts', exclude: ['node_modules', 'dist', 'server/temp'] },
})
