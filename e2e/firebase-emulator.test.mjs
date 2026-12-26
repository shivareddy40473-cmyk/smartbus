import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import {
  launchBrowser,
  openPage,
  detailValue,
  waitUntil,
  delay,
  getFreePort,
  startNode,
  waitForHttp,
  frontendDir,
  backendDir,
  rootDir,
} from './helpers.mjs'

/**
 * Full Firebase live path against the local Firebase Emulator Suite.
 * Requires Java 25+ and network access for `npx firebase-tools`.
 * Run with: npm run test:firebase
 */

const PROJECT_ID = 'demo-smartbus'
const DATABASE_URL = `https://${PROJECT_ID}-default-rtdb.firebaseio.com`
const WEB_CONFIG = {
  VITE_FIREBASE_API_KEY: 'demo-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT_ID}.firebaseapp.com`,
  VITE_FIREBASE_DATABASE_URL: DATABASE_URL,
  VITE_FIREBASE_PROJECT_ID: PROJECT_ID,
  VITE_FIREBASE_APP_ID: '1:1:web:smartbus',
  VITE_FIREBASE_USE_EMULATOR: 'true',
}
const ADMIN_EMAIL = 'admin@smartbus.test'
const ADMIN_PASSWORD = 'admin123456'
const DRIVER_EMAIL = 'ravi@smartbus.test'
const DRIVER_PASSWORD = 'driver123456'

let browser
let emulators
let backend
let base
let adminToken
let driverToken
const PASSENGER_EMAIL = 'passenger@smartbus.test'
const PASSENGER_PASSWORD = 'pass123456'
const distDir = path.join(frontendDir, 'dist-e2e-firebase')

function javaHome() {
  if (process.env.JAVA_HOME && existsSync(path.join(process.env.JAVA_HOME, 'bin'))) return process.env.JAVA_HOME
  const candidates = [
    'C:/Program Files/Eclipse Adoptium',
    'C:/Program Files/Java',
    '/usr/lib/jvm',
  ]
  for (const dir of candidates) {
    if (!existsSync(dir)) continue
    const entries = spawnSync('ls', [dir], { encoding: 'utf8' }).stdout || ''
    for (const name of entries.split(/\r?\n/).filter((line) => /jdk|jre|java/i.test(line))) {
      const home = path.join(dir, name)
      if (existsSync(path.join(home, 'bin'))) return home
    }
  }
  throw new Error('Java 25+ is required for the Firebase emulators. Set JAVA_HOME.')
}

function killTree(pid) {
  if (!pid) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // Already stopped.
    }
  }
}

// Emulator child processes outlive the npx wrapper on Windows, so also stop
// any process that still listens on the emulator ports.
function killEmulatorPorts() {
  if (process.platform !== 'win32') return
  const out = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout || ''
  for (const line of out.split(/\r?\n/)) {
    if (!/LISTENING/.test(line)) continue
    if (!/:(4400|9099|9000)\s/.test(line)) continue
    const pid = line.trim().split(/\s+/).pop()
    if (pid && pid !== '0') spawnSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' })
  }
}

function startEmulators() {
  const child = spawn(
    'npx',
    ['--yes', 'firebase-tools', 'emulators:start', '--only', 'auth,database', '--project', PROJECT_ID],
    {
      cwd: rootDir,
      env: { ...process.env, JAVA_HOME: javaHome() },
      shell: process.platform === 'win32',
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  )
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk.toString()))
  child.stderr.on('data', (chunk) => (output += chunk.toString()))
  return {
    child,
    output: () => output,
    async stop() {
      killTree(child.pid)
      killEmulatorPorts()
      child.stdout?.destroy()
      child.stderr?.destroy()
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(3000)])
    },
  }
}

async function signInWithPassword(email, password) {
  const response = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  )
  const data = await response.json()
  if (!response.ok) throw new Error(`Emulator sign-in failed for ${email}: ${JSON.stringify(data)}`)
  return data.idToken
}

async function api(urlPath, { method = 'GET', body, token } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${base}api${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => null)
  return { status: response.status, data }
}

before(async () => {
  rmSync(distDir, { recursive: true, force: true })
  const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-e2e-firebase'], {
    cwd: frontendDir,
    env: {
      ...process.env,
      VITE_API_BASE_URL: '/api',
      VITE_DEMO_AUTH: 'false',
      VITE_BASE_PATH: '/',
      ...WEB_CONFIG,
    },
    encoding: 'utf8',
  })
  if (build.status !== 0) throw new Error(`Firebase frontend build failed:\n${build.stdout}\n${build.stderr}`)

  emulators = startEmulators()
  try {
    await waitForHttp('http://127.0.0.1:9099/', null, 90000)
    // The database emulator answers 401 until a token is supplied, so poll the port only.
    const started = Date.now()
    while (Date.now() - started < 90000) {
      const up = await fetch('http://127.0.0.1:9000/').then(() => true).catch(() => false)
      if (up) break
      await delay(250)
    }
  } catch (error) {
    await emulators.stop()
    throw new Error(`Firebase emulators did not start.\n${emulators.output()}\n${error.message}`)
  }

  const port = await getFreePort()
  base = `http://127.0.0.1:${port}/`
  backend = startNode(['server.js'], {
    cwd: backendDir,
    env: {
      NODE_ENV: 'production',
      DEMO_AUTH: 'false',
      PORT: String(port),
      FRONTEND_DIST: distDir,
      CORS_ORIGIN: base.replace(/\/$/, ''),
      FIREBASE_PROJECT_ID: PROJECT_ID,
      FIREBASE_DATABASE_URL: DATABASE_URL,
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_DATABASE_EMULATOR_HOST: '127.0.0.1:9000',
      BOOTSTRAP_ADMIN_EMAIL: ADMIN_EMAIL,
      BOOTSTRAP_ADMIN_PASSWORD: ADMIN_PASSWORD,
    },
    label: 'smartbus-firebase-backend',
  })
  await waitForHttp(`${base}api/health`, backend)
  browser = await launchBrowser()
})

after(async () => {
  await browser?.close()
  await backend?.stop()
  await emulators?.stop()
  rmSync(distDir, { recursive: true, force: true })
})

test('firebase emulator live path', async (t) => {
  await t.test('backend verifies Firebase ID tokens and enforces roles', async () => {
    const health = await api('/health')
    assert.equal(health.data.firebase, true)
    assert.equal(health.data.demoAuth, false)

    adminToken = await signInWithPassword(ADMIN_EMAIL, ADMIN_PASSWORD)
    const me = await api('/auth/me', { token: adminToken })
    assert.equal(me.status, 200)
    assert.equal(me.data.user.role, 'admin')

    const bad = await api('/auth/me', { token: 'not-a-real-token' })
    assert.equal(bad.status, 401)
    const anonymous = await api('/admin/overview')
    assert.equal(anonymous.status, 401)

    // Seed stops, a route, a bus, and an assigned driver through the admin API.
    for (const stop of [
      { stopId: 'S1', name: 'MG Road', latitude: 12.975, longitude: 77.606 },
      { stopId: 'S2', name: 'Indiranagar', latitude: 12.978, longitude: 77.64 },
    ]) {
      const res = await api('/admin/stops', { method: 'POST', body: stop, token: adminToken })
      assert.equal(res.status, 200)
    }
    const route = await api('/admin/routes', {
      method: 'POST',
      body: { routeId: 'R1', routeName: 'Route 1', stopIds: ['S1', 'S2'] },
      token: adminToken,
    })
    assert.equal(route.status, 200)
    const bus = await api('/admin/buses', {
      method: 'POST',
      body: { busId: 'BUS1', busNumber: 'KA01 AB 1234', routeId: 'R1' },
      token: adminToken,
    })
    assert.equal(bus.status, 201)
    const driver = await api('/admin/drivers', {
      method: 'POST',
      body: { userId: 'DRV1', name: 'Ravi Kumar', email: DRIVER_EMAIL, password: DRIVER_PASSWORD },
      token: adminToken,
    })
    assert.equal(driver.status, 200)
    const assignment = await api('/admin/assignments', {
      method: 'POST',
      body: { driverId: 'DRV1', busId: 'BUS1' },
      token: adminToken,
    })
    assert.equal(assignment.status, 200)

    // A passenger account made with the Auth emulator cannot post locations.
    const passengerSignUp = await fetch(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: PASSENGER_EMAIL, password: PASSENGER_PASSWORD, returnSecureToken: true }),
      },
    )
    const passenger = await passengerSignUp.json()
    const passengerProfile = await api('/auth/register', {
      method: 'POST',
      body: { name: 'Test Passenger' },
      token: passenger.idToken,
    })
    assert.equal(passengerProfile.status, 201)
    const passengerPost = await api('/buses/BUS1/location', {
      method: 'POST',
      body: { latitude: 12.975, longitude: 77.606 },
      token: passenger.idToken,
    })
    assert.equal(passengerPost.status, 403)

    // The assigned driver can start tracking and post a location.
    driverToken = await signInWithPassword(DRIVER_EMAIL, DRIVER_PASSWORD)
    const driverMe = await api('/auth/me', { token: driverToken })
    assert.equal(driverMe.data.user.role, 'driver')
    assert.equal(driverMe.data.user.assignedBusId, 'BUS1')
    const start = await api('/buses/BUS1/tracking/start', { method: 'POST', token: driverToken })
    assert.equal(start.status, 200)
    const post = await api('/buses/BUS1/location', {
      method: 'POST',
      body: { latitude: 12.976, longitude: 77.61, accuracy: 8, speedKmh: 24, heading: 90 },
      token: driverToken,
    })
    assert.equal(post.status, 200)
    const location = await api('/buses/BUS1/location')
    assert.equal(location.data.latitude, 12.976)
    assert.equal(location.data.tracking, true)
  })

  await t.test('driver signs in with Firebase Auth and shares browser GPS', async () => {
    const { context, page, errors } = await openPage(browser, {
      geolocation: { latitude: 12.9821, longitude: 77.6333, accuracy: 10 },
      permissions: ['geolocation'],
    })
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await page.getByText('Live: Firebase + API', { exact: true }).waitFor()
      await page.getByLabel('Email', { exact: true }).fill(DRIVER_EMAIL)
      await page.getByLabel('Password', { exact: true }).fill(DRIVER_PASSWORD)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByRole('heading', { name: 'Driver dashboard' }).waitFor({ timeout: 15000 })
      await waitUntil(async () => (await detailValue(page, 'Assigned bus')).includes('KA01 AB 1234 (BUS1)'), {
        message: 'driver dashboard did not load the assigned bus from the API',
      })

      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText('Tracking active. Real GPS location sent.').waitFor({ timeout: 12000 })
      await waitUntil(
        async () => {
          const res = await api('/buses/BUS1/location')
          return res.data?.tracking === true && res.data?.source === 'browser-geolocation' && res.data?.latitude === 12.9821
        },
        { timeoutMs: 12000, intervalMs: 300, message: 'API did not store the browser GPS update from the Firebase driver' },
      )

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      await waitUntil(async () => (await api('/buses/BUS1/location')).data.tracking === false, {
        message: 'API did not record stop tracking',
      })
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
    }
  })

  await t.test('browser signs in with Firebase Auth and sees live database updates', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await page.getByText('Live: Firebase + API', { exact: true }).waitFor()
      await page.getByLabel('Email', { exact: true }).fill(PASSENGER_EMAIL)
      await page.getByLabel('Password', { exact: true }).fill(PASSENGER_PASSWORD)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor({ timeout: 15000 })
      await page.getByRole('heading', { name: 'Live map' }).waitFor()
      await waitUntil(async () => (await detailValue(page, 'Bus number')).includes('KA01 AB 1234'), {
        message: 'passenger did not load the bus list from the API',
      })
      await waitUntil(async () => (await detailValue(page, 'Coordinates')).includes('12.98210'), {
        message: 'passenger did not show the current live location',
      })

      // The driver posts a new location through the API; the passenger page must
      // pick it up live from the Realtime Database subscription.
      const update = await api('/buses/BUS1/location', {
        method: 'POST',
        body: { latitude: 12.9805, longitude: 77.6215, accuracy: 6, speedKmh: 30, heading: 120 },
        token: driverToken,
      })
      assert.equal(update.status, 200)
      await waitUntil(async () => (await detailValue(page, 'Coordinates')).includes('12.98050'), {
        timeoutMs: 12000,
        intervalMs: 300,
        message: 'passenger page did not show the new location from the Realtime Database',
      })
      assert.deepEqual(errors, [])
    } finally {
      await context.close()
    }
  })
})
