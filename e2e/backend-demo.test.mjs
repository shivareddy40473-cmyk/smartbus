import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import path from 'node:path'
import {
  launchBrowser,
  openPage,
  signInDemo,
  detailValue,
  waitUntil,
  delay,
  getFreePort,
  startNode,
  waitForHttp,
  frontendDir,
  backendDir,
} from './helpers.mjs'

let browser
let backend
let base
const distDir = path.join(frontendDir, 'dist-e2e')

before(async () => {
  rmSync(distDir, { recursive: true, force: true })
  const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-e2e'], {
    cwd: frontendDir,
    env: {
      ...process.env,
      VITE_API_BASE_URL: '/api',
      VITE_DEMO_AUTH: 'true',
      VITE_BASE_PATH: '/',
      VITE_FIREBASE_API_KEY: '',
      VITE_FIREBASE_AUTH_DOMAIN: '',
      VITE_FIREBASE_DATABASE_URL: '',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '',
    },
    encoding: 'utf8',
  })
  if (build.status !== 0) throw new Error(`Backend-demo frontend build failed:\n${build.stdout}\n${build.stderr}`)

  const port = await getFreePort()
  base = `http://127.0.0.1:${port}/`
  backend = startNode(['server.js'], {
    cwd: backendDir,
    env: {
      NODE_ENV: 'test',
      DEMO_AUTH: 'true',
      PORT: String(port),
      FRONTEND_DIST: distDir,
      CORS_ORIGIN: base.replace(/\/$/, ''),
      DEMO_SIM_INTERVAL_MS: '1000',
    },
    label: 'smartbus-backend',
  })
  await waitForHttp(`${base}api/health`, backend)
  browser = await launchBrowser()
})

after(async () => {
  await browser?.close()
  await backend?.stop()
  rmSync(distDir, { recursive: true, force: true })
})

async function api(urlPath, { method = 'GET', body, admin = false } = {}) {
  const headers = admin ? { 'x-demo-role': 'admin', 'x-demo-user-id': 'ADM001' } : {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${base}api${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => null)
  return { status: response.status, data }
}

async function driverAction(urlPath, driverId = 'DRV001') {
  const response = await fetch(`${base}api${urlPath}`, {
    method: 'POST',
    headers: { 'x-demo-role': 'driver', 'x-demo-user-id': driverId },
  })
  return response.json().catch(() => null)
}

test('backend demo UI', async (t) => {
  await t.test('passenger sees data and live updates from the Express API', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await page.getByText('Backend demo: simulated data', { exact: true }).waitFor()
      await page.getByText('Sign in (demo)', { exact: true }).waitFor()
      await signInDemo(page, 'passenger')
      await page.getByRole('heading', { name: 'Live map' }).waitFor()
      await waitUntil(async () => (await page.locator('.leaflet-marker-icon').count()) >= 1, { message: 'bus markers did not render' })
      assert.match(await detailValue(page, 'Bus number'), /AP39 Z 1234/)

      const first = await detailValue(page, 'Coordinates')
      await waitUntil(async () => (await detailValue(page, 'Coordinates')) !== first, {
        timeoutMs: 12000,
        intervalMs: 500,
        message: 'map details did not refresh after the backend simulator moved the bus',
      })

      const live = await api('/buses/BUS101/location')
      assert.equal(live.status, 200)
      assert.equal(live.data.tracking, true)
      assert.ok(Date.now() - live.data.updatedAt < 6000, 'backend location timestamp should be recent')

      const search = page.getByLabel('Search bus or route', { exact: true })
      await search.fill('AP39 Y 2468')
      await page.getByRole('button', { name: /AP39 Y 2468/ }).click()
      await page.getByText('Location is stale. Showing the last known position; do not treat this as live.').waitFor()
      assert.match(await detailValue(page, 'Approx. ETA (end stop)'), /Unavailable/)
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('unassigned driver cannot start tracking from the UI', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV003')
      await page.getByRole('heading', { name: 'Driver dashboard' }).waitFor()
      assert.match(await detailValue(page, 'Assigned bus'), /None/)
      assert.equal(await page.getByRole('button', { name: 'Start tracking' }).isDisabled(), true)
      assert.equal(await page.getByRole('button', { name: 'Stop tracking' }).isDisabled(), true)
      await page.getByText('No assigned bus. An admin must assign a bus before location sharing can be used.').waitFor()
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('assigned driver sends browser GPS, stops and resumes through the API', async () => {
    const { context, page, errors } = await openPage(browser, {
      geolocation: { latitude: 15.8271, longitude: 78.0399, accuracy: 9 },
      permissions: ['geolocation'],
    })
    try {
      await driverAction('/buses/BUS101/tracking/start')
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV001')
      await page.getByRole('heading', { name: 'Driver dashboard' }).waitFor()
      assert.match(await detailValue(page, 'Assigned bus'), /AP39 Z 1234 \(BUS101\)/)
      await waitUntil(async () => await detailValue(page, 'Tracking state').then((text) => /Tracking active/.test(text)), {
        message: 'driver dashboard did not show the active backend tracking state',
      })

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      await waitUntil(async () => (await api('/buses/BUS101/location')).data.tracking === false, {
        message: 'backend did not record stop tracking',
      })

      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText('Tracking active. Real GPS location sent.').waitFor({ timeout: 12000 })
      assert.match(await detailValue(page, 'GPS permission'), /Granted/)
      assert.match(await detailValue(page, 'Tracking state'), /Tracking active/)

      await waitUntil(
        async () => {
          const res = await api('/buses/BUS101/location')
          return res.data?.tracking === true && res.data?.source === 'browser-geolocation' && res.data?.latitude === 15.8271
        },
        { timeoutMs: 12000, intervalMs: 300, message: 'backend did not store the browser GPS update' },
      )
      const stored = await api('/buses/BUS101/location')
      assert.equal(stored.data.longitude, 78.0399)
      assert.equal(stored.data.accuracy, 9)

      // The demo simulator must not overwrite fresh real GPS data.
      await delay(2300)
      const stillGps = await api('/buses/BUS101/location')
      assert.equal(stillGps.data.latitude, 15.8271)
      assert.equal(stillGps.data.longitude, 78.0399)
      assert.equal(stillGps.data.source, 'browser-geolocation')

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
      await waitUntil(async () => (await api('/buses/BUS101/location')).data.tracking === false, {
        message: 'backend did not record the final stop',
      })
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('denied GPS permission leaves tracking active but reports the error', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      const cdp = await context.newCDPSession(page)
      await cdp.send('Browser.setPermission', {
        permission: { name: 'geolocation' },
        setting: 'denied',
        origin: base.replace(/\/$/, ''),
      })
      await driverAction('/buses/BUS101/tracking/stop')
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'driver', 'DRV001')
      await waitUntil(
        async () =>
          (await page.getByRole('button', { name: 'Stop tracking' }).isDisabled()) &&
          (await page.getByRole('button', { name: 'Start tracking' }).isEnabled()),
        { message: 'driver dashboard did not settle to the stopped state' },
      )
      await page.getByRole('button', { name: 'Start tracking' }).click()
      await page.getByText(/Location permission denied\. Real GPS will not be shared\./).waitFor({ timeout: 10000 })
      assert.match(await detailValue(page, 'GPS permission'), /Denied/)
      await waitUntil(async () => (await api('/buses/BUS101/location')).data.tracking === true, {
        message: 'tracking should remain active after a GPS permission error',
      })

      await page.getByRole('button', { name: 'Stop tracking' }).click()
      await page.getByText('Tracking stopped. Location sharing is off.').waitFor()
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })

  await t.test('admin CRUD changes persist through the Express API and reload', async () => {
    const { context, page, errors } = await openPage(browser)
    try {
      await page.goto(base, { waitUntil: 'domcontentloaded' })
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()
      const busSection = page.locator('section', { has: page.getByRole('heading', { name: 'Bus management' }) })
      const driverSection = page.locator('section', { has: page.getByRole('heading', { name: 'Driver management & assignments' }) })

      await page.getByLabel('Stop ID', { exact: true }).fill('STOP009')
      await page.getByLabel('Stop name', { exact: true }).fill('Backend Depot')
      await page.getByLabel('Stop latitude', { exact: true }).fill('15.7123')
      await page.getByLabel('Stop longitude', { exact: true }).fill('78.1011')
      await page.getByLabel('Stop landmark', { exact: true }).fill('API landmark')
      await page.getByRole('button', { name: 'Save stop', exact: true }).click()
      await page.getByText('Stop saved.', { exact: true }).waitFor()

      await page.getByLabel('Route ID', { exact: true }).fill('R003')
      await page.getByLabel('Route name', { exact: true }).fill('Backend Depot - Tech Park')
      await page.getByLabel('Route stop IDs', { exact: true }).fill('STOP009,STOP008')
      await page.getByRole('button', { name: 'Save route', exact: true }).click()
      await page.getByText('Route saved.', { exact: true }).waitFor()

      await page.getByLabel('Bus ID', { exact: true }).fill('BUS103')
      await page.getByLabel('Bus number', { exact: true }).fill('AP39 B 1030')
      await page.getByLabel('Bus route', { exact: true }).selectOption('R003')
      await page.getByLabel('Bus capacity', { exact: true }).fill('32')
      await page.getByRole('button', { name: 'Save bus', exact: true }).click()
      await page.getByText('Bus saved.', { exact: true }).waitFor()
      const busRow = busSection.locator('tbody tr', { hasText: 'AP39 B 1030' })
      await busRow.waitFor()

      await page.getByLabel('Driver ID', { exact: true }).fill('DRV004')
      await page.getByLabel('Driver name', { exact: true }).fill('Backend Driver')
      await page.getByLabel('Driver email', { exact: true }).fill('backend.driver@example.com')
      await page.getByLabel('Assign bus to driver', { exact: true }).selectOption('BUS103')
      await page.getByRole('button', { name: 'Save driver', exact: true }).click()
      await page.getByText('Driver saved.', { exact: true }).waitFor()
      const driverRow = driverSection.locator('tbody tr', { hasText: 'backend.driver@example.com' })
      await driverRow.waitFor()
      assert.equal(await driverRow.locator('select').inputValue(), 'BUS103')

      const createdBus = await api('/buses/BUS103')
      assert.equal(createdBus.status, 200)
      assert.equal(createdBus.data.route.routeId, 'R003')
      assert.equal(createdBus.data.stops.length, 2)
      assert.equal(createdBus.data.driverId, 'DRV004')
      let driverList = await api('/admin/drivers', { admin: true })
      assert.equal(driverList.data.find((driver) => driver.userId === 'DRV004').assignedBusId, 'BUS103')

      // Assign another driver through the table dropdown; the old driver is unassigned.
      await page.getByLabel('Assigned bus for Unassigned Driver', { exact: true }).selectOption('BUS103')
      await page.getByText('Driver assignment updated.', { exact: true }).waitFor()
      await waitUntil(async () => {
        const res = await api('/admin/overview', { admin: true })
        const drivers = res.data.drivers
        return drivers.find((driver) => driver.userId === 'DRV003').assignedBusId === 'BUS103' && drivers.find((driver) => driver.userId === 'DRV004').assignedBusId === null
      }, { message: 'driver reassignment did not persist' })

      // Edit and verify through the API.
      await busRow.getByRole('button', { name: 'Edit', exact: true }).click()
      await page.getByText('Editing BUS103.', { exact: true }).waitFor()
      assert.equal(await page.getByLabel('Bus ID', { exact: true }).isEditable(), false)
      await page.getByLabel('Bus status', { exact: true }).selectOption('inactive')
      await page.getByLabel('Bus capacity', { exact: true }).fill('28')
      await page.getByRole('button', { name: 'Update bus', exact: true }).click()
      await page.getByText('Bus updated.', { exact: true }).waitFor()
      await busRow.getByText('Inactive', { exact: true }).waitFor()

      const edited = await api('/buses/BUS103')
      assert.equal(edited.data.status, 'inactive')
      assert.equal(edited.data.capacity, 28)

      // Reload and sign in again: the server data must still be there.
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.getByText('Sign in (demo)', { exact: true }).waitFor()
      await signInDemo(page, 'admin')
      await page.getByRole('heading', { name: 'Bus management' }).waitFor()
      await busSection.locator('tbody tr', { hasText: 'AP39 B 1030' }).waitFor()
      await page.getByText('Backend Depot', { exact: true }).first().waitFor()

      // Remove the bus; assignments must be cleared on the server.
      await busSection.locator('tbody tr', { hasText: 'AP39 B 1030' }).getByRole('button', { name: 'Remove', exact: true }).click()
      await page.getByText('Bus removed.', { exact: true }).waitFor()
      await waitUntil(async () => (await api('/buses/BUS103')).status === 404, { message: 'backend did not delete the bus' })
      driverList = await api('/admin/drivers', { admin: true })
      assert.equal(driverList.data.find((driver) => driver.userId === 'DRV003').assignedBusId, null)
      assert.equal(driverList.data.find((driver) => driver.userId === 'DRV004').assignedBusId, null)
      assert.equal(await page.getByLabel('Assigned bus for Backend Driver', { exact: true }).inputValue(), '')
    } finally {
      await context.close()
    }
    assert.deepEqual(errors, [])
  })
})
