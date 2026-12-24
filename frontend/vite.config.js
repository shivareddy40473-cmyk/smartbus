import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // One .env at the repository root is shared by the backend and the frontend.
  const envDir = path.resolve(process.cwd(), '..')
  const env = loadEnv(mode, envDir, '')
  return {
    // GitHub Pages project sites are served from /<repo>/. Set VITE_BASE_PATH at build time.
    base: process.env.VITE_BASE_PATH || env.VITE_BASE_PATH || '/',
    envDir,
    plugins: [react()],
    server: {
      port: 5173,
    },
    preview: {
      port: 4173,
    },
  }
})
