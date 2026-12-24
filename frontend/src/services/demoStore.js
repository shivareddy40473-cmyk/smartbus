import { BUSES, ROUTES, STOPS, DRIVERS, INITIAL_LOCATIONS } from '../data/sampleData'

const STORAGE_KEY = 'smartbus_demo_state_v1'

function clone(obj) {
  return JSON.parse(JSON.stringify(obj))
}

function defaultState() {
  return {
    buses: clone(BUSES),
    routes: clone(ROUTES),
    stops: clone(STOPS),
    drivers: clone(DRIVERS),
    locations: clone(INITIAL_LOCATIONS),
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    // basic shape check
    if (!parsed?.buses || !parsed?.routes || !parsed?.stops) return defaultState()
    return { ...defaultState(), ...parsed }
  } catch {
    return defaultState()
  }
}

let state = load()
const listeners = new Set()

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage errors (private mode/quota)
  }
}

function emit() {
  persist()
  const snapshot = getState()
  listeners.forEach((fn) => fn(snapshot))
}

export function getState() {
  return clone(state)
}

export function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetDemoState() {
  state = defaultState()
  emit()
}

// Replace demo data with data read from the API (used when a backend is configured).
export function replaceRemoteData(next) {
  for (const key of ['buses', 'routes', 'stops', 'drivers', 'locations']) {
    if (Object.prototype.hasOwnProperty.call(next, key) && next[key] != null) {
      state[key] = clone(next[key])
    }
  }
  emit()
}

export function getBusById(busId) {
  return clone(state.buses.find((b) => b.busId === busId) || null)
}

export function getRouteById(routeId) {
  return clone(state.routes.find((r) => r.routeId === routeId) || null)
}

export function getStopsForRoute(routeId) {
  const route = state.routes.find((r) => r.routeId === routeId)
  if (!route) return []
  const byId = new Map(state.stops.map((s) => [s.stopId, s]))
  return route.stopIds.map((id) => byId.get(id)).filter(Boolean).map(clone)
}

export function getBusLocation(busId) {
  return clone(state.locations[busId] || null)
}

export function listBuses() {
  return clone(state.buses)
}
export function listRoutes() {
  return clone(state.routes)
}
export function listStops() {
  return clone(state.stops)
}
export function listDrivers() {
  return clone(state.drivers)
}

export function upsertBus(bus) {
  const idx = state.buses.findIndex((b) => b.busId === bus.busId)
  if (idx >= 0) state.buses[idx] = { ...state.buses[idx], ...bus }
  else state.buses.push(bus)
  emit()
  return getBusById(bus.busId)
}

export function deleteBus(busId) {
  state.buses = state.buses.filter((b) => b.busId !== busId)
  delete state.locations[busId]
  state.drivers = state.drivers.map((d) => (d.assignedBusId === busId ? { ...d, assignedBusId: null } : d))
  emit()
}

export function upsertDriver(driver) {
  const idx = state.drivers.findIndex((d) => d.userId === driver.userId)
  if (idx >= 0) state.drivers[idx] = { ...state.drivers[idx], ...driver }
  else state.drivers.push(driver)
  emit()
  return clone(state.drivers.find((d) => d.userId === driver.userId))
}

export function upsertRoute(route) {
  const idx = state.routes.findIndex((r) => r.routeId === route.routeId)
  if (idx >= 0) state.routes[idx] = { ...state.routes[idx], ...route }
  else state.routes.push(route)
  emit()
  return getRouteById(route.routeId)
}

export function upsertStop(stop) {
  const idx = state.stops.findIndex((s) => s.stopId === stop.stopId)
  if (idx >= 0) state.stops[idx] = { ...state.stops[idx], ...stop }
  else state.stops.push(stop)
  emit()
  return clone(state.stops.find((s) => s.stopId === stop.stopId))
}

export function assignDriverToBus(driverId, busId) {
  state.drivers = state.drivers.map((d) => {
    if (d.userId === driverId) return { ...d, assignedBusId: busId || null }
    // ensure a bus has only one driver in demo
    if (busId && d.assignedBusId === busId) return { ...d, assignedBusId: null }
    return d
  })
  state.buses = state.buses.map((b) => {
    if (b.busId === busId) return { ...b, driverId: driverId || null }
    if (b.driverId === driverId && b.busId !== busId) return { ...b, driverId: null }
    return b
  })
  emit()
}

export function setBusLocation(busId, patch) {
  const prev = state.locations[busId] || { busId, tracking: false }
  state.locations[busId] = {
    ...prev,
    ...patch,
    busId,
    updatedAt: patch.updatedAt ?? Date.now(),
  }
  emit()
  return getBusLocation(busId)
}

export function setTracking(busId, tracking) {
  const prev = state.locations[busId] || { busId }
  state.locations[busId] = { ...prev, busId, tracking, updatedAt: Date.now() }
  if (!tracking) state.locations[busId].speedKmh = 0
  emit()
  return getBusLocation(busId)
}
