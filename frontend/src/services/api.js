import {
  getState,
  getBusById,
  getRouteById,
  getStopsForRoute,
  getBusLocation,
  listBuses,
  listRoutes,
  listStops,
  listDrivers,
  upsertBus,
  upsertDriver,
  upsertRoute,
  upsertStop,
  assignDriverToBus,
  setBusLocation,
  setTracking,
  resetDemoState,
  replaceRemoteData,
  deleteBus,
} from './demoStore'
import { advanceBusLocation } from './locationSimulator'
import { firebaseClientConfigured } from './firebase'

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const DEMO_BACKEND_AUTH = import.meta.env.VITE_DEMO_AUTH === 'true'

let apiAuth = { token: null, role: null, userId: null }

export function setApiAuth(next = {}) {
  apiAuth = { token: next.token || null, role: next.role || null, userId: next.userId || null }
}

export function usingBackend() {
  return Boolean(API_BASE)
}

/**
 * local-demo: no backend; data stays in this browser and movement is simulated.
 * backend-demo: Express API with DEMO_AUTH=true; never use in production.
 * firebase: Firebase Authentication + Realtime Database + Express API.
 * unconfigured: an API URL is set, but neither Firebase nor demo auth is configured.
 */
export function appMode() {
  if (!API_BASE) return 'local-demo'
  if (firebaseClientConfigured()) return 'firebase'
  if (DEMO_BACKEND_AUTH) return 'backend-demo'
  return 'unconfigured'
}

async function http(path, { method = 'GET', body, role, userId, skipAuth = false } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (!skipAuth) {
    if (apiAuth.token) {
      headers.Authorization = `Bearer ${apiAuth.token}`
    } else if (DEMO_BACKEND_AUTH) {
      const demoRole = apiAuth.role || role
      const demoUser = apiAuth.userId || userId
      if (demoRole) headers['x-demo-role'] = demoRole
      if (demoUser) headers['x-demo-user-id'] = demoUser
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`)
    err.status = res.status
    err.data = data
    throw err
  }
  return data
}

function enrichBus(bus) {
  const route = getRouteById(bus.routeId)
  const location = getBusLocation(bus.busId)
  return { ...bus, routeName: route?.routeName || null, location }
}

export async function fetchBuses() {
  if (usingBackend()) return http('/buses')
  return listBuses().map(enrichBus)
}

export async function fetchBus(busId) {
  if (usingBackend()) return http(`/buses/${encodeURIComponent(busId)}`)
  const bus = getBusById(busId)
  if (!bus) throw new Error('Bus not found')
  const route = getRouteById(bus.routeId)
  const stops = getStopsForRoute(bus.routeId)
  const location = getBusLocation(busId)
  return { ...bus, route, stops, location }
}

export async function fetchRoutes() {
  if (usingBackend()) return http('/routes')
  return listRoutes()
}

export async function fetchRoute(routeId) {
  if (usingBackend()) return http(`/routes/${encodeURIComponent(routeId)}`)
  const route = getRouteById(routeId)
  if (!route) throw new Error('Route not found')
  return { ...route, stops: getStopsForRoute(routeId) }
}

export async function fetchDrivers() {
  if (usingBackend()) return http('/admin/drivers')
  return listDrivers()
}

export async function fetchStops() {
  if (usingBackend()) return http('/stops')
  return listStops()
}

export async function fetchAdminOverview() {
  if (usingBackend()) return http('/admin/overview')
  const state = getState()
  return {
    counts: {
      buses: state.buses.length,
      drivers: state.drivers.length,
      routes: state.routes.length,
      stops: state.stops.length,
      activeTracking: Object.values(state.locations).filter((loc) => loc?.tracking).length,
    },
    buses: state.buses.map(enrichBus),
    drivers: state.drivers,
    routes: state.routes,
    stops: state.stops,
  }
}

export async function fetchMe() {
  const data = await http('/auth/me')
  return data.user
}

export async function registerProfile(name) {
  const data = await http('/auth/register', { method: 'POST', body: { name } })
  return data.user
}

export async function loginDemo(role, userId, name) {
  const data = await http('/auth/login', { method: 'POST', body: { role, userId, name }, skipAuth: true })
  setApiAuth({ role: data.user.role, userId: data.user.userId || userId })
  return data.user
}

// Mutations: demo mode uses the local store; backend mode calls the API.
export async function saveBus(bus, { role = 'admin' } = {}) {
  const exists = Boolean(bus._exists)
  if (usingBackend()) {
    return exists
      ? http(`/admin/buses/${encodeURIComponent(bus.busId)}`, { method: 'PUT', body: bus, role })
      : http('/admin/buses', { method: 'POST', body: bus, role })
  }
  const current = getBusById(bus.busId)
  if (!exists && current) throw new Error('Bus already exists')
  if (exists && !current) throw new Error('Bus not found')
  return upsertBus(bus)
}

export async function removeBus(busId, { role = 'admin' } = {}) {
  if (usingBackend()) return http(`/admin/buses/${encodeURIComponent(busId)}`, { method: 'DELETE', role })
  return deleteBus(busId)
}

export async function saveDriver(driver, { role = 'admin' } = {}) {
  if (usingBackend()) return http('/admin/drivers', { method: 'POST', body: driver, role })
  return upsertDriver(driver)
}

export async function saveRoute(route, { role = 'admin' } = {}) {
  if (usingBackend()) return http('/admin/routes', { method: 'POST', body: route, role })
  return upsertRoute(route)
}

export async function saveStop(stop, { role = 'admin' } = {}) {
  if (usingBackend()) return http('/admin/stops', { method: 'POST', body: stop, role })
  return upsertStop(stop)
}

export async function assignDriver(driverId, busId, { role = 'admin' } = {}) {
  if (usingBackend()) return http('/admin/assignments', { method: 'POST', body: { driverId, busId }, role })
  return assignDriverToBus(driverId, busId)
}

export async function startTracking(busId, { role = 'driver', userId } = {}) {
  if (usingBackend()) return http(`/buses/${encodeURIComponent(busId)}/tracking/start`, { method: 'POST', role, userId })
  return setTracking(busId, true)
}

export async function stopTracking(busId, { role = 'driver', userId } = {}) {
  if (usingBackend()) return http(`/buses/${encodeURIComponent(busId)}/tracking/stop`, { method: 'POST', role, userId })
  return setTracking(busId, false)
}

export async function pushLocation(busId, location, { role = 'driver', userId } = {}) {
  if (usingBackend()) {
    return http(`/buses/${encodeURIComponent(busId)}/location`, { method: 'POST', body: location, role, userId })
  }
  return setBusLocation(busId, { ...location, tracking: true })
}

// Pull live data from the backend into the local store so the dashboards use
// one data shape whether or not a backend is configured.
async function refreshRemote() {
  try {
    const busList = await http('/buses')
    const routeList = await http('/routes')
    const stopList = await http('/stops')

    const routes = await Promise.all(
      routeList.map(async (route) => {
        try {
          return await http(`/routes/${encodeURIComponent(route.routeId)}`)
        } catch {
          return route
        }
      }),
    )

    const locations = {}
    for (const bus of busList) if (bus.location) locations[bus.busId] = bus.location

    const next = { buses: busList, routes, stops: stopList, locations }
    if (apiAuth.role === 'admin' || !apiAuth.role) {
      try {
        next.drivers = await http('/admin/drivers')
      } catch {
        // Non-admin sessions cannot list drivers; keep whatever is already shown.
      }
    }
    replaceRemoteData(next)
  } catch {
    // Offline or backend unavailable: keep the last good data (or demo data).
  }
}

// Refresh tick: advances simulated motion locally, or syncs from the API.
export function refreshData() {
  if (usingBackend()) {
    refreshRemote()
    return
  }
  tickSimulation()
}

export function tickSimulation() {
  const state = getState()
  for (const bus of state.buses) {
    const loc = state.locations[bus.busId]
    if (bus.status !== 'active' || !loc?.tracking) continue
    // Real GPS updates from this browser take priority for a short window.
    if (loc.source === 'browser-geolocation' && Date.now() - Number(loc.updatedAt || 0) < 30000) continue
    advanceBusLocation(bus.busId)
  }
}

export function resetDemo() {
  resetDemoState()
}

export { http }
