/**
 * Data access layer.
 *
 * Firebase Realtime Database is used when Firebase Admin credentials are
 * configured. Otherwise the in-memory demo store is used. This keeps the
 * local demo (and the API tests) runnable without cloud credentials.
 */
import { getFirebaseDb, getFirebaseAuth, firebaseEnabled } from './firebase.js'
import {
  db,
  getBus as demoGetBus,
  getRoute as demoGetRoute,
  getDriver as demoGetDriver,
  upsertById,
  removeById,
  assignDriverToBus as demoAssignDriverToBus,
} from './dataStore.js'

function listFromValue(value) {
  if (!value) return []
  return Object.entries(value).map(([key, item]) => ({ ...item, _key: key }))
}

function withoutKey(items) {
  return items.map(({ _key, ...item }) => item)
}

async function read(path) {
  const snapshot = await getFirebaseDb().ref(path).get()
  return snapshot.val()
}

async function update(path, value) {
  await getFirebaseDb().ref(path).update(value)
}

export function isFirebase() {
  return firebaseEnabled()
}

export async function listBuses() {
  if (!isFirebase()) return db.buses.map((bus) => ({ ...bus }))
  return withoutKey(listFromValue(await read('/buses')))
}

export async function getBus(busId) {
  if (!isFirebase()) {
    const bus = demoGetBus(busId)
    return bus ? { ...bus } : null
  }
  const bus = await read(`/buses/${busId}`)
  return bus ? { ...bus, busId: bus.busId || busId } : null
}

export async function listRoutes() {
  if (!isFirebase()) return db.routes.map((route) => ({ ...route }))
  return withoutKey(listFromValue(await read('/routes')))
}

export async function getRoute(routeId) {
  if (!isFirebase()) {
    const route = demoGetRoute(routeId)
    return route ? { ...route } : null
  }
  const route = await read(`/routes/${routeId}`)
  return route ? { ...route, routeId: route.routeId || routeId } : null
}

export async function listStops() {
  if (!isFirebase()) return db.stops.map((stop) => ({ ...stop }))
  return withoutKey(listFromValue(await read('/stops')))
}

export async function getRouteStops(routeId) {
  const route = await getRoute(routeId)
  if (!route) return []
  const stops = await listStops()
  const byId = new Map(stops.map((stop) => [stop.stopId, stop]))
  return (route.stopIds || []).map((id) => byId.get(id)).filter(Boolean)
}

export async function listDrivers() {
  if (!isFirebase()) return db.drivers.map((driver) => ({ ...driver }))
  return withoutKey(listFromValue(await read('/drivers')))
}

export async function getDriver(userId) {
  if (!isFirebase()) {
    const driver = demoGetDriver(userId)
    return driver ? { ...driver } : null
  }
  const driver = await read(`/drivers/${userId}`)
  return driver ? { ...driver, userId: driver.userId || userId } : null
}

export async function getUser(userId) {
  if (!isFirebase()) {
    const user = (db.users || []).find((item) => item.userId === userId)
    if (user) return { ...user }
    return getDriver(userId)
  }
  const user = await read(`/users/${userId}`)
  return user ? { ...user, userId: user.userId || userId } : null
}

export async function createUser(user) {
  const clean = {
    userId: user.userId,
    name: user.name,
    email: user.email || '',
    role: user.role || 'passenger',
  }
  if (!isFirebase()) {
    if ((db.users || []).some((item) => item.userId === clean.userId)) return null
    db.users = db.users || []
    db.users.push(clean)
    return { ...clean }
  }
  const existing = await read(`/users/${clean.userId}`)
  if (existing) return null
  await getFirebaseDb().ref(`/users/${clean.userId}`).set(clean)
  return clean
}

export async function upsertDriver(driver, { password } = {}) {
  const clean = {
    userId: driver.userId,
    name: driver.name,
    email: driver.email || '',
    role: 'driver',
    assignedBusId: driver.assignedBusId || null,
  }

  if (!isFirebase()) {
    return { ...upsertById(db.drivers, 'userId', clean) }
  }

  const auth = getFirebaseAuth()
  const existingDriver = await getDriver(clean.userId)
  if (!existingDriver) {
    if (!clean.email || !password) {
      throw Object.assign(new Error('Email and password are required to create a new driver account.'), { status: 400 })
    }
    try {
      await auth.getUser(clean.userId)
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error
      await auth.createUser({
        uid: clean.userId,
        email: clean.email,
        password,
        displayName: clean.name,
      })
    }
  } else if (password) {
    await auth.updateUser(clean.userId, { password, displayName: clean.name }).catch((error) => {
      if (error.code !== 'auth/user-not-found') throw error
    })
  }

  await auth.setCustomUserClaims(clean.userId, { role: 'driver' }).catch(() => {})
  await update('/', {
    [`drivers/${clean.userId}`]: clean,
    [`users/${clean.userId}`]: {
      userId: clean.userId,
      name: clean.name,
      email: clean.email,
      role: 'driver',
    },
  })
  return clean
}

export async function upsertStop(stop) {
  const clean = {
    stopId: stop.stopId,
    name: stop.name,
    latitude: Number(stop.latitude),
    longitude: Number(stop.longitude),
    landmark: stop.landmark || '',
  }
  if (!isFirebase()) return { ...upsertById(db.stops, 'stopId', clean) }
  await getFirebaseDb().ref(`/stops/${clean.stopId}`).set(clean)
  return clean
}

export async function upsertRoute(route) {
  const clean = {
    routeId: route.routeId,
    routeName: route.routeName,
    startStopId: route.stopIds[0],
    endStopId: route.stopIds[route.stopIds.length - 1],
    stopIds: route.stopIds,
  }
  if (!isFirebase()) return { ...upsertById(db.routes, 'routeId', clean) }
  await getFirebaseDb().ref(`/routes/${clean.routeId}`).set(clean)
  return clean
}

export async function createBus(bus) {
  const clean = {
    busId: bus.busId,
    busNumber: bus.busNumber,
    routeId: bus.routeId,
    status: bus.status || 'active',
    capacity: Number(bus.capacity) || 0,
    driverId: bus.driverId || null,
  }
  if (!isFirebase()) {
    db.buses.push(clean)
    return { ...clean }
  }
  await getFirebaseDb().ref(`/buses/${clean.busId}`).set(clean)
  return clean
}

export async function updateBus(busId, patch) {
  if (!isFirebase()) {
    const bus = demoGetBus(busId)
    if (!bus) return null
    Object.assign(bus, patch)
    return { ...bus }
  }
  await update(`/buses/${busId}`, patch)
  return getBus(busId)
}

export async function deleteBus(busId) {
  if (!isFirebase()) {
    const bus = demoGetBus(busId)
    if (!bus) return false
    removeById(db.buses, 'busId', busId)
    delete db.locations[busId]
    for (const driver of db.drivers) if (driver.assignedBusId === busId) driver.assignedBusId = null
    return true
  }

  const bus = await getBus(busId)
  const drivers = await listDrivers()
  const changes = { [`buses/${busId}`]: null, [`busLocations/${busId}`]: null }
  for (const driver of drivers) {
    if (driver.assignedBusId === busId) changes[`drivers/${driver.userId}/assignedBusId`] = null
  }
  if (bus?.driverId) {
    changes[`drivers/${bus.driverId}/assignedBusId`] = null
    changes[`users/${bus.driverId}/assignedBusId`] = null
  }
  await update('/', changes)
  return true
}

export async function assignDriverToBus(driverId, busId) {
  if (!isFirebase()) {
    demoAssignDriverToBus(driverId, busId)
    return
  }

  const changes = {}
  if (driverId) {
    const driver = await getDriver(driverId)
    if (!driver) throw Object.assign(new Error('Driver not found'), { status: 404 })
    if (driver.assignedBusId && driver.assignedBusId !== busId) {
      changes[`buses/${driver.assignedBusId}/driverId`] = null
    }
    changes[`drivers/${driverId}/assignedBusId`] = busId || null
    changes[`users/${driverId}/assignedBusId`] = busId || null
  }

  if (busId) {
    const bus = await getBus(busId)
    if (!bus) throw Object.assign(new Error('Bus not found'), { status: 404 })
    if (bus.driverId && bus.driverId !== driverId) {
      changes[`drivers/${bus.driverId}/assignedBusId`] = null
      changes[`users/${bus.driverId}/assignedBusId`] = null
    }
    changes[`buses/${busId}/driverId`] = driverId || null
  }

  if (Object.keys(changes).length) await update('/', changes)
}

export async function getLocation(busId) {
  if (!isFirebase()) {
    const location = db.locations[busId]
    return location ? { ...location } : null
  }
  const location = await read(`/busLocations/${busId}`)
  return location ? { ...location, busId: location.busId || busId } : null
}

export async function saveLocation(busId, location) {
  if (!isFirebase()) {
    db.locations[busId] = { ...location }
    return { ...location }
  }
  await getFirebaseDb().ref(`/busLocations/${busId}`).set(location)
  return location
}

// Optional first-admin bootstrap for a fresh Firebase project.
export async function ensureBootstrapAdmin() {
  if (!isFirebase()) return null
  const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim()
  const password = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '')
  if (!email) return null

  const auth = getFirebaseAuth()
  let account
  try {
    account = await auth.getUserByEmail(email)
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error
    if (password.length < 6) {
      throw new Error('BOOTSTRAP_ADMIN_PASSWORD (at least 6 characters) is required to create the first admin.')
    }
    account = await auth.createUser({ email, password, displayName: 'SmartBus Admin' })
  }

  await auth.setCustomUserClaims(account.uid, { role: 'admin' })
  const existing = await read(`/users/${account.uid}`)
  if (!existing || existing.role !== 'admin') {
    await update('/', {
      [`users/${account.uid}`]: {
        userId: account.uid,
        name: existing?.name || account.displayName || 'SmartBus Admin',
        email,
        role: 'admin',
      },
    })
  }
  return account.uid
}
