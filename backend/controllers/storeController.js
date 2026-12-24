import * as repository from '../services/repository.js'

function validateLatLng(latitude, longitude) {
  const lat = Number(latitude)
  const lon = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'Latitude and longitude must be numbers'
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return 'Coordinates out of range'
  return null
}

function validateTelemetry({ accuracy, speedKmh, heading }) {
  if (accuracy != null && (!Number.isFinite(Number(accuracy)) || Number(accuracy) < 0)) {
    return 'Accuracy must be a non-negative number'
  }
  if (speedKmh != null && (!Number.isFinite(Number(speedKmh)) || Number(speedKmh) < 0 || Number(speedKmh) > 200)) {
    return 'Speed must be between 0 and 200 km/h'
  }
  if (heading != null && (!Number.isFinite(Number(heading)) || Number(heading) < 0 || Number(heading) > 360)) {
    return 'Heading must be between 0 and 360 degrees'
  }
  return null
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
}

async function enrichBus(bus) {
  const [route, location] = await Promise.all([repository.getRoute(bus.routeId), repository.getLocation(bus.busId)])
  return { ...bus, routeName: route?.routeName || null, location: location || null }
}

async function assertAssignedDriver(req, bus) {
  if (req.user?.role !== 'driver') {
    const error = new Error('Only an authorized driver can share bus location')
    error.status = 403
    throw error
  }
  if (!req.user.userId) {
    const error = new Error('Driver identity missing')
    error.status = 403
    throw error
  }
  const driver = await repository.getDriver(req.user.userId)
  if (!driver) {
    const error = new Error('Driver record not found')
    error.status = 403
    throw error
  }
  if (driver.assignedBusId !== bus.busId) {
    const error = new Error('Driver is not assigned to this bus')
    error.status = 403
    throw error
  }
  return driver
}

export const listBuses = asyncRoute(async (_req, res) => {
  const buses = await repository.listBuses()
  res.json(await Promise.all(buses.map(enrichBus)))
})

export const getBusById = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  const [route, stops, location] = await Promise.all([
    repository.getRoute(bus.routeId),
    repository.getRouteStops(bus.routeId),
    repository.getLocation(bus.busId),
  ])
  res.json({ ...bus, route, stops, location: location || null })
})

export const listRoutes = asyncRoute(async (_req, res) => {
  res.json(await repository.listRoutes())
})

export const getRouteById = asyncRoute(async (req, res) => {
  const route = await repository.getRoute(req.params.id)
  if (!route) return res.status(404).json({ error: 'Route not found' })
  res.json({ ...route, stops: await repository.getRouteStops(route.routeId) })
})

export const listStops = asyncRoute(async (_req, res) => {
  res.json(await repository.listStops())
})

export const getLocation = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  res.json((await repository.getLocation(bus.busId)) || null)
})

export const updateLocation = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  if (bus.status !== 'active') return res.status(400).json({ error: 'Bus is not active' })

  await assertAssignedDriver(req, bus)

  const { latitude, longitude, accuracy, speedKmh, heading, source } = req.body || {}
  const coordErr = validateLatLng(latitude, longitude)
  if (coordErr) return res.status(400).json({ error: coordErr })
  const telemetryErr = validateTelemetry({ accuracy, speedKmh, heading })
  if (telemetryErr) return res.status(400).json({ error: telemetryErr })

  const prev = (await repository.getLocation(bus.busId)) || { busId: bus.busId }
  const next = {
    ...prev,
    busId: bus.busId,
    latitude: Number(Number(latitude).toFixed(6)),
    longitude: Number(Number(longitude).toFixed(6)),
    accuracy: accuracy == null ? prev.accuracy ?? null : Math.round(Number(accuracy)),
    speedKmh: speedKmh == null ? prev.speedKmh ?? null : Number(speedKmh),
    heading: heading == null ? prev.heading ?? null : Math.round(Number(heading)),
    source: source === 'browser-geolocation' ? 'browser-geolocation' : prev.source || 'api',
    tracking: true,
    updatedAt: Date.now(),
  }
  res.json(await repository.saveLocation(bus.busId, next))
})

export const startTracking = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  if (bus.status !== 'active') return res.status(400).json({ error: 'Bus is not active' })
  await assertAssignedDriver(req, bus)

  const prev = (await repository.getLocation(bus.busId)) || { busId: bus.busId }
  const next = { ...prev, busId: bus.busId, tracking: true, updatedAt: Date.now() }
  await repository.saveLocation(bus.busId, next)
  res.json({ ok: true, busId: bus.busId, tracking: true, updatedAt: next.updatedAt })
})

export const stopTracking = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  await assertAssignedDriver(req, bus)

  const prev = (await repository.getLocation(bus.busId)) || { busId: bus.busId }
  const next = { ...prev, busId: bus.busId, tracking: false, speedKmh: 0, updatedAt: Date.now() }
  await repository.saveLocation(bus.busId, next)
  res.json({ ok: true, busId: bus.busId, tracking: false, updatedAt: next.updatedAt })
})

export const adminOverview = asyncRoute(async (_req, res) => {
  const [buses, drivers, routes, stops] = await Promise.all([
    repository.listBuses(),
    repository.listDrivers(),
    repository.listRoutes(),
    repository.listStops(),
  ])
  const enriched = await Promise.all(buses.map(enrichBus))
  res.json({
    counts: {
      buses: buses.length,
      drivers: drivers.length,
      routes: routes.length,
      stops: stops.length,
      activeTracking: enriched.filter((bus) => bus.location?.tracking).length,
    },
    buses: enriched,
    drivers,
    routes,
    stops,
  })
})

export const createBus = asyncRoute(async (req, res) => {
  const { busId, busNumber, routeId, status = 'active', capacity = 40, driverId = null } = req.body || {}
  if (!busId || !busNumber || !routeId) return res.status(400).json({ error: 'busId, busNumber, routeId are required' })
  if (!/^[A-Za-z0-9_-]{2,32}$/.test(String(busId))) {
    return res.status(400).json({ error: 'busId must be 2-32 letters, numbers, hyphens or underscores' })
  }
  if (!['active', 'inactive'].includes(status)) return res.status(400).json({ error: 'Status must be active or inactive' })
  if (await repository.getBus(busId)) return res.status(409).json({ error: 'Bus already exists' })
  if (!(await repository.getRoute(routeId))) return res.status(400).json({ error: 'Route not found' })
  if (driverId && !(await repository.getDriver(driverId))) return res.status(400).json({ error: 'Driver not found' })

  const bus = await repository.createBus({ busId, busNumber, routeId, status, capacity, driverId })
  if (driverId) await repository.assignDriverToBus(driverId, busId)
  res.status(201).json(bus)
})

export const updateBus = asyncRoute(async (req, res) => {
  const bus = await repository.getBus(req.params.id)
  if (!bus) return res.status(404).json({ error: 'Bus not found' })
  const patch = req.body || {}
  if (patch.routeId != null && !(await repository.getRoute(patch.routeId))) {
    return res.status(400).json({ error: 'Route not found' })
  }
  if (patch.status != null && !['active', 'inactive'].includes(patch.status)) {
    return res.status(400).json({ error: 'Status must be active or inactive' })
  }
  if (patch.busNumber != null && !String(patch.busNumber).trim()) {
    return res.status(400).json({ error: 'busNumber cannot be empty' })
  }
  if (patch.driverId && !(await repository.getDriver(patch.driverId))) {
    return res.status(400).json({ error: 'Driver not found' })
  }

  const allowed = {}
  if (patch.busNumber != null) allowed.busNumber = String(patch.busNumber).trim()
  if (patch.routeId != null) allowed.routeId = patch.routeId
  if (patch.status != null) allowed.status = patch.status
  if (patch.capacity != null) allowed.capacity = Number(patch.capacity) || 0

  if (Object.prototype.hasOwnProperty.call(patch, 'driverId')) {
    const nextDriver = patch.driverId || null
    if (nextDriver) await repository.assignDriverToBus(nextDriver, bus.busId)
    else if (bus.driverId) await repository.assignDriverToBus(bus.driverId, null)
    allowed.driverId = nextDriver
  }

  const updated = await repository.updateBus(bus.busId, allowed)
  res.json(updated)
})

export const deleteBus = asyncRoute(async (req, res) => {
  const deleted = await repository.deleteBus(req.params.id)
  if (!deleted) return res.status(404).json({ error: 'Bus not found' })
  res.json({ ok: true })
})

export const listDrivers = asyncRoute(async (_req, res) => {
  res.json(await repository.listDrivers())
})

export const upsertDriver = asyncRoute(async (req, res) => {
  const { userId, name, email, assignedBusId = null, password } = req.body || {}
  if (!userId || !name) return res.status(400).json({ error: 'userId and name are required' })
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(String(userId))) {
    return res.status(400).json({ error: 'userId must be 2-64 letters, numbers, hyphens or underscores' })
  }
  if (assignedBusId && !(await repository.getBus(assignedBusId))) {
    return res.status(400).json({ error: 'Assigned bus not found' })
  }

  try {
    const driver = await repository.upsertDriver(
      { userId, name, email, assignedBusId: assignedBusId || null },
      { password },
    )
    await repository.assignDriverToBus(userId, assignedBusId || null)
    res.json(driver)
  } catch (error) {
    if (error?.code === 'auth/email-already-exists') {
      return res.status(409).json({ error: 'That email is already used by another Firebase account.' })
    }
    if (error?.code === 'auth/invalid-password') {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' })
    }
    throw error
  }
})

export const upsertStop = asyncRoute(async (req, res) => {
  const { stopId, name, latitude, longitude, landmark = '' } = req.body || {}
  if (!stopId || !name) return res.status(400).json({ error: 'stopId and name are required' })
  const err = validateLatLng(latitude, longitude)
  if (err) return res.status(400).json({ error: err })
  res.json(await repository.upsertStop({ stopId, name, latitude, longitude, landmark }))
})

export const upsertRoute = asyncRoute(async (req, res) => {
  const { routeId, routeName, stopIds } = req.body || {}
  if (!routeId || !routeName || !Array.isArray(stopIds) || stopIds.length < 2) {
    return res.status(400).json({ error: 'routeId, routeName, and stopIds[>=2] are required' })
  }
  const stops = await repository.listStops()
  const known = new Set(stops.map((stop) => stop.stopId))
  const missing = stopIds.filter((id) => !known.has(id))
  if (missing.length) return res.status(400).json({ error: `Unknown stop IDs: ${missing.join(', ')}` })
  res.json(await repository.upsertRoute({ routeId, routeName, stopIds }))
})

export const createAssignment = asyncRoute(async (req, res) => {
  const { driverId, busId } = req.body || {}
  if (!driverId) return res.status(400).json({ error: 'driverId is required' })
  if (!(await repository.getDriver(driverId))) return res.status(404).json({ error: 'Driver not found' })
  if (busId && !(await repository.getBus(busId))) return res.status(404).json({ error: 'Bus not found' })
  await repository.assignDriverToBus(driverId, busId || null)
  res.json({ ok: true, driverId, busId: busId || null })
})

export const me = (req, res) => {
  res.json({ user: req.user })
}

export const registerProfile = asyncRoute(async (req, res) => {
  if (!req.user?.userId) return res.status(401).json({ error: 'Authentication required' })
  const name = String(req.body?.name || req.user.name || '').trim()
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must be 2-80 characters' })

  const existing = await repository.getUser(req.user.userId)
  if (existing) return res.status(409).json({ error: 'A profile already exists for this account' })

  const created = await repository.createUser({
    userId: req.user.userId,
    name,
    email: req.user.email || '',
    role: 'passenger',
  })
  if (!created) return res.status(409).json({ error: 'A profile already exists for this account' })
  res.status(201).json({ user: { ...created, assignedBusId: null } })
})

export const demoLogin = asyncRoute(async (req, res) => {
  if (process.env.DEMO_AUTH !== 'true') {
    return res.status(400).json({ error: 'Use Firebase Authentication on the client, then call /api/auth/me.' })
  }
  const { role = 'passenger', userId = null, name = 'Demo User' } = req.body || {}
  if (!['passenger', 'driver', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role' })
  const base = { userId, name, role }
  if (role === 'driver' && userId) {
    const driver = await repository.getDriver(userId)
    if (!driver) return res.status(404).json({ error: 'Driver not found' })
    return res.json({ ok: true, user: { ...base, ...driver, role: 'driver' } })
  }
  res.json({ ok: true, user: base })
})
