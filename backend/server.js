import express from 'express'
import cors from 'cors'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import apiRouter from './routes/api.js'
import { startDemoSimulator } from './services/demoSimulator.js'
import { firebaseEnabled, initFirebase } from './services/firebase.js'
import { ensureBootstrapAdmin } from './services/repository.js'

const IS_PROD = process.env.NODE_ENV === 'production'
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173'
const allowedOrigins = CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow non-browser clients (curl, health checks) and listed origins.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true)
        return cb(new Error(`Origin not allowed: ${origin}`))
      },
    }),
  )
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'smartbus-backend',
      time: new Date().toISOString(),
      demoAuth: process.env.DEMO_AUTH === 'true',
      firebase: firebaseEnabled(),
    })
  })

  app.use('/api', apiRouter)

  // Serve the built frontend so one backend can host the whole app.
  // Only when a build exists (dist/), so API-only deployments are unaffected.
  const defaultDist = fileURLToPath(new URL('../frontend/dist', import.meta.url))
  const distPath = path.resolve(process.env.FRONTEND_DIST || defaultDist)
  if (existsSync(path.join(distPath, 'index.html'))) {
    app.use(express.static(distPath, { maxAge: '1h', index: false }))
    // SPA fallback: serve index.html for unknown routes, but never /api.
    app.get(/^\/(?!api(\/|$)).*/, (_req, res) => res.sendFile(path.join(distPath, 'index.html')))
  }

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found', path: req.path })
  })

  // CORS rejections and other errors must not leak stack traces.
  app.use((err, _req, res, _next) => {
    if (err?.message?.includes('Origin not allowed')) {
      return res.status(403).json({ error: 'Origin not allowed' })
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON' })
    }
    if (!err?.status || err.status >= 500) console.error(err)
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' })
  })

  return app
}

export const app = createApp()

export async function startServer({ port = Number(process.env.PORT) || 4000 } = {}) {
  if (IS_PROD && process.env.DEMO_AUTH === 'true') {
    throw new Error('Refusing to start: DEMO_AUTH=true must not be used in production.')
  }
  if (IS_PROD && !firebaseEnabled()) {
    throw new Error(
      'Refusing to start: production needs Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_DATABASE_URL, FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON).',
    )
  }
  if (firebaseEnabled()) {
    initFirebase()
    const adminId = await ensureBootstrapAdmin()
    if (adminId) console.log('Bootstrap administrator account is ready.')
  }

  const defaultDist = fileURLToPath(new URL('../frontend/dist', import.meta.url))
  const distPath = path.resolve(process.env.FRONTEND_DIST || defaultDist)
  if (existsSync(path.join(distPath, 'index.html'))) {
    console.log(`Serving frontend from ${distPath}`)
  } else {
    console.warn(`No frontend build found at ${distPath}; API-only mode. Run "npm run build" in frontend/.`)
  }

  if (IS_PROD && CORS_ORIGIN.includes('localhost')) {
    console.warn('CORS_ORIGIN includes localhost in production. Set it to your deployed frontend origin(s).')
  }

  if (process.env.DEMO_AUTH === 'true') {
    startDemoSimulator(Number(process.env.DEMO_SIM_INTERVAL_MS || 5000))
  }

  const server = app.listen(port, () => {
    console.log(
      `SmartBus API listening on http://localhost:${port} (demoAuth=${process.env.DEMO_AUTH === 'true'}, firebase=${firebaseEnabled()})`,
    )
  })
  return server
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  startServer().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
