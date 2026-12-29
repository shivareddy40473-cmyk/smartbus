import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

process.env.NODE_ENV = 'test'
process.env.DEMO_AUTH = 'true'
process.env.CORS_ORIGIN = 'http://allowed.test'
delete process.env.FIREBASE_PROJECT_ID
delete process.env.FIREBASE_DATABASE_URL
delete process.env.FIREBASE_SERVICE_ACCOUNT_PATH
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON
delete process.env.GOOGLE_APPLICATION_CREDENTIALS

const { app } = await import('../server.js')
const backendDir = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)))

const server = await new Promise((resolve) => {
  const instance = app.listen(0, '127.0.0.1', () => resolve(instance))
})
const base = `http://127.0.0.1:${server.address().port}/api`

async function request(urlPath, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  return { status: res.status, data }
}

const asDriver = (userId) => ({ 'x-demo-role': 'driver', 'x-demo-user-id': userId })
const asAdmin = { 'x-demo-role': 'admin', 'x-demo-user-id': 'ADM001' }
const asPassenger = { 'x-demo-role': 'passenger', 'x-demo-user-id': 'USR001' }

test('SmartBus API', async (t) => {
  t.after(() => server.close())

  await t.test('health endpoint reports demo mode', async () => {
    const { status, data } = await request('/health')
    assert.equal(status, 200)
    assert.equal(data.ok, true)
    assert.equal(data.demoAuth, true)
    assert.equal(data.firebase, false)
  })

  await t.test('passengers can list buses, details, routes and stops', async () => {
    const buses = await request('/buses')
    assert.equal(buses.status, 200)
    assert.equal(buses.data.length, 3)
    const bus = buses.data.find((item) => item.busId === 'BUS101')
    assert.ok(bus)
    assert.match(bus.routeName, /Central Station/)
    assert.ok(bus.location.latitude)

    const detail = await request('/buses/BUS101')
    assert.equal(detail.status, 200)
    assert.equal(detail.data.route.routeId, 'R001')
    assert.equal(detail.data.stops.length, 8)

    const route = await request('/routes/R001')
    assert.equal(route.status, 200)
    assert.equal(route.data.stops.length, 8)

    const stops = await request('/stops')
    assert.equal(stops.status, 200)
    assert.equal(stops.data.length, 8)

    const missing = await request('/buses/NOPE')
    assert.equal(missing.status, 404)
  })

  await t.test('passengers can list all bus services and the student timetable', async () => {
    const services = await request('/services')
    assert.equal(services.status, 200)
    assert.equal(services.data.services.length, 128)
    const first = services.data.services.find((item) => item.serviceNo === '2085')
    assert.ok(first)
    assert.equal(first.destination, 'Tirupathi')
    assert.equal(first.leavesAtLabel, '9:45 PM')

    const timetable = await request('/timetable')
    assert.equal(timetable.status, 200)
    assert.equal(timetable.data.routes.length, 38)
    const stops = timetable.data.routes.reduce((sum, route) => sum + route.stops.length, 0)
    assert.equal(stops, 533)
  })

  await t.test('unauthenticated, passenger, admin and unassigned callers cannot post locations', async () => {
    const payload = { latitude: 15.82, longitude: 78.04, accuracy: 10 }
    assert.equal((await request('/buses/BUS101/location', { method: 'POST', body: payload })).status, 401)
    assert.equal((await request('/buses/BUS101/location', { method: 'POST', body: payload, headers: asPassenger })).status, 403)
    assert.equal((await request('/buses/BUS101/location', { method: 'POST', body: payload, headers: asAdmin })).status, 403)
    assert.equal((await request('/buses/BUS102/location', { method: 'POST', body: payload, headers: asDriver('DRV001') })).status, 403)
    assert.equal((await request('/buses/BUS101/location', { method: 'POST', body: payload, headers: asDriver('DRV003') })).status, 403)
    // Invalid demo role is rejected before authorization.
    assert.equal(
      (await request('/buses/BUS101/location', { method: 'POST', body: payload, headers: { 'x-demo-role': 'superuser' } })).status,
      401,
    )
  })

  await t.test('assigned driver can post valid location updates with server timestamps', async () => {
    const before = Date.now()
    const ok = await request('/buses/BUS101/location', {
      method: 'POST',
      headers: asDriver('DRV001'),
      body: { latitude: 15.8271, longitude: 78.0389, accuracy: 12.4, speedKmh: 21, heading: 95 },
    })
    assert.equal(ok.status, 200)
    assert.equal(ok.data.busId, 'BUS101')
    assert.equal(ok.data.latitude, 15.8271)
    assert.equal(ok.data.longitude, 78.0389)
    assert.equal(ok.data.accuracy, 12)
    assert.equal(ok.data.tracking, true)
    assert.ok(ok.data.updatedAt >= before && ok.data.updatedAt <= Date.now())

    const latest = await request('/buses/BUS101/location')
    assert.equal(latest.status, 200)
    assert.equal(latest.data.latitude, 15.8271)
  })

  await t.test('invalid coordinates, telemetry and inactive buses are rejected', async () => {
    const bad = [
      { latitude: 100, longitude: 78 },
      { latitude: 15, longitude: -181 },
      { latitude: 'abc', longitude: 78 },
      { latitude: 15.8, longitude: 78, accuracy: -1 },
      { latitude: 15.8, longitude: 78, speedKmh: 500 },
      { latitude: 15.8, longitude: 78, heading: 400 },
    ]
    for (const body of bad) {
      const res = await request('/buses/BUS101/location', { method: 'POST', body, headers: asDriver('DRV001') })
      assert.equal(res.status, 400, JSON.stringify(body))
    }

    const inactive = await request('/buses/BUS201/tracking/start', { method: 'POST', headers: asDriver('DRV003') })
    assert.equal(inactive.status, 400)

    const malformed = await fetch(`${base}/buses/BUS101/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...asDriver('DRV001') },
      body: '{bad json',
    })
    assert.equal(malformed.status, 400)
  })

  await t.test('assigned driver can stop and restart tracking', async () => {
    const stopped = await request('/buses/BUS101/tracking/stop', { method: 'POST', headers: asDriver('DRV001') })
    assert.equal(stopped.status, 200)
    assert.equal(stopped.data.tracking, false)
    const afterStop = await request('/buses/BUS101/location')
    assert.equal(afterStop.data.tracking, false)

    const started = await request('/buses/BUS101/tracking/start', { method: 'POST', headers: asDriver('DRV001') })
    assert.equal(started.status, 200)
    assert.equal(started.data.tracking, true)

    assert.equal((await request('/buses/BUS101/tracking/stop', { method: 'POST', headers: asPassenger })).status, 403)
  })

  await t.test('admin endpoints require an admin and validate input', async () => {
    assert.equal((await request('/admin/overview')).status, 401)
    assert.equal((await request('/admin/overview', { headers: asPassenger })).status, 403)
    assert.equal((await request('/admin/overview', { headers: asDriver('DRV001') })).status, 403)

    const overview = await request('/admin/overview', { headers: asAdmin })
    assert.equal(overview.status, 200)
    assert.equal(overview.data.counts.buses, 3)
    assert.equal(overview.data.counts.routes, 2)
    assert.equal(overview.data.counts.stops, 8)
    assert.ok(overview.data.counts.activeTracking >= 1)
  })

  await t.test('admin can create, update and delete a bus, including driver assignment', async () => {
    const noRoute = await request('/admin/buses', {
      method: 'POST',
      headers: asAdmin,
      body: { busId: 'BUS999', busNumber: 'AP39 Z 9999', routeId: 'NOPE' },
    })
    assert.equal(noRoute.status, 400)

    const created = await request('/admin/buses', {
      method: 'POST',
      headers: asAdmin,
      body: { busId: 'BUS103', busNumber: 'AP39 Z 1030', routeId: 'R002', capacity: 36, driverId: 'DRV003' },
    })
    assert.equal(created.status, 201)
    assert.equal(created.data.busId, 'BUS103')

    const duplicate = await request('/admin/buses', {
      method: 'POST',
      headers: asAdmin,
      body: { busId: 'BUS103', busNumber: 'AP39 Z 1030', routeId: 'R002' },
    })
    assert.equal(duplicate.status, 409)

    let drivers = await request('/admin/drivers', { headers: asAdmin })
    assert.equal(drivers.data.find((driver) => driver.userId === 'DRV003').assignedBusId, 'BUS103')

    const updated = await request('/admin/buses/BUS103', {
      method: 'PUT',
      headers: asAdmin,
      body: { status: 'inactive', capacity: 30, driverId: 'DRV002' },
    })
    assert.equal(updated.status, 200)
    assert.equal(updated.data.status, 'inactive')
    assert.equal(updated.data.capacity, 30)

    drivers = await request('/admin/drivers', { headers: asAdmin })
    assert.equal(drivers.data.find((driver) => driver.userId === 'DRV002').assignedBusId, 'BUS103')
    assert.equal(drivers.data.find((driver) => driver.userId === 'DRV003').assignedBusId, null)

    const removed = await request('/admin/buses/BUS103', { method: 'DELETE', headers: asAdmin })
    assert.equal(removed.status, 200)
    assert.equal((await request('/buses/BUS103')).status, 404)

    drivers = await request('/admin/drivers', { headers: asAdmin })
    assert.equal(drivers.data.find((driver) => driver.userId === 'DRV002').assignedBusId, null)

    // Restore BUS102's original driver for any later checks.
    const restored = await request('/admin/assignments', {
      method: 'POST',
      headers: asAdmin,
      body: { driverId: 'DRV002', busId: 'BUS102' },
    })
    assert.equal(restored.status, 200)
  })

  await t.test('admin can create and update drivers, routes and stops', async () => {
    const driver = await request('/admin/drivers', {
      method: 'POST',
      headers: asAdmin,
      body: { userId: 'DRV004', name: 'Test Driver', email: 'test.driver@smartbus.demo' },
    })
    assert.equal(driver.status, 200)
    assert.equal(driver.data.assignedBusId, null)

    const stop = await request('/admin/stops', {
      method: 'POST',
      headers: asAdmin,
      body: { stopId: 'STOP009', name: 'New Terminal', latitude: 15.73, longitude: 78.1, landmark: 'Test' },
    })
    assert.equal(stop.status, 200)

    const route = await request('/admin/routes', {
      method: 'POST',
      headers: asAdmin,
      body: { routeId: 'R003', routeName: 'New Terminal - Tech Park', stopIds: ['STOP009', 'STOP008'] },
    })
    assert.equal(route.status, 200)
    assert.equal(route.data.startStopId, 'STOP009')
    assert.equal(route.data.endStopId, 'STOP008')

    const badStop = await request('/admin/stops', {
      method: 'POST',
      headers: asAdmin,
      body: { stopId: 'STOP010', name: 'Bad', latitude: 200, longitude: 78 },
    })
    assert.equal(badStop.status, 400)

    const unknownStop = await request('/admin/routes', {
      method: 'POST',
      headers: asAdmin,
      body: { routeId: 'R004', routeName: 'Broken', stopIds: ['STOP001', 'NOPE'] },
    })
    assert.equal(unknownStop.status, 400)
  })

  await t.test('profile registration creates a passenger only once', async () => {
    const headers = { 'x-demo-role': 'passenger', 'x-demo-user-id': 'USR002' }
    const me = await request('/auth/me', { headers })
    assert.equal(me.status, 200)
    assert.equal(me.data.user.role, 'passenger')

    const created = await request('/auth/register', { method: 'POST', headers, body: { name: 'New Passenger', role: 'admin' } })
    assert.equal(created.status, 201)
    assert.equal(created.data.user.role, 'passenger')
    assert.equal(created.data.user.name, 'New Passenger')

    const duplicate = await request('/auth/register', { method: 'POST', headers, body: { name: 'Again' } })
    assert.equal(duplicate.status, 409)

    const tooShort = await request('/auth/register', {
      method: 'POST',
      headers: { 'x-demo-role': 'passenger', 'x-demo-user-id': 'USR003' },
      body: { name: 'A' },
    })
    assert.equal(tooShort.status, 400)
  })

  await t.test('login helper is demo-only', async () => {
    const login = await request('/auth/login', { method: 'POST', body: { role: 'driver', userId: 'DRV001' } })
    assert.equal(login.status, 200)
    assert.equal(login.data.user.assignedBusId, 'BUS101')
    assert.equal(login.data.user.role, 'driver')
  })

  await t.test('CORS allowlist works', async () => {
    const allowed = await request('/health', { headers: { Origin: 'http://allowed.test' } })
    assert.equal(allowed.status, 200)
    const blocked = await request('/health', { headers: { Origin: 'http://evil.test' } })
    assert.equal(blocked.status, 403)
  })
})

test('production refuses unsafe demo auth and missing Firebase configuration', () => {
  const cleanEnv = { ...process.env, NODE_ENV: 'production', PORT: '0' }
  delete cleanEnv.FIREBASE_PROJECT_ID
  delete cleanEnv.FIREBASE_DATABASE_URL
  delete cleanEnv.FIREBASE_SERVICE_ACCOUNT_PATH
  delete cleanEnv.FIREBASE_SERVICE_ACCOUNT_JSON
  delete cleanEnv.GOOGLE_APPLICATION_CREDENTIALS

  const demo = spawnSync(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: { ...cleanEnv, DEMO_AUTH: 'true' },
    encoding: 'utf8',
    timeout: 15000,
  })
  assert.notEqual(demo.status, 0)
  assert.match(demo.stderr, /DEMO_AUTH=true must not be used in production/)

  const unconfigured = spawnSync(process.execPath, ['server.js'], {
    cwd: backendDir,
    env: { ...cleanEnv, DEMO_AUTH: 'false' },
    encoding: 'utf8',
    timeout: 15000,
  })
  assert.notEqual(unconfigured.status, 0)
  assert.match(unconfigured.stderr, /production needs Firebase Admin credentials/)
})
