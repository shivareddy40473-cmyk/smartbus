import { db, getRouteStops } from './dataStore.js'

// Moves simulated buses along their route so a deployed demo shows live motion.
// Never enabled in production (gated by DEMO_AUTH in server.js).
const STEP_DEG = 0.0006
const positions = new Map()

export function advanceDemoLocations() {
  for (const bus of db.buses) {
    if (bus.status !== 'active') continue
    const loc = db.locations[bus.busId]
    if (!loc || loc.tracking !== true) continue
    // Do not overwrite fresh browser GPS updates in local demo/backend-demo mode.
    if (loc.source === 'browser-geolocation' && Date.now() - Number(loc.updatedAt || 0) < 30000) continue

    const stops = getRouteStops(bus.routeId)
    if (stops.length < 2) continue

    let idx = positions.get(bus.busId) ?? 0
    if (idx >= stops.length) idx = 0
    const target = stops[idx]

    const dLat = target.latitude - loc.latitude
    const dLon = target.longitude - loc.longitude
    const dist = Math.hypot(dLat, dLon)

    if (dist <= STEP_DEG) {
      positions.set(bus.busId, (idx + 1) % stops.length)
      continue
    }

    db.locations[bus.busId] = {
      ...loc,
      latitude: loc.latitude + (dLat / dist) * STEP_DEG,
      longitude: loc.longitude + (dLon / dist) * STEP_DEG,
      speedKmh: 24 + Math.random() * 12,
      accuracy: 12 + Math.floor(Math.random() * 15),
      source: 'demo-simulator',
      updatedAt: Date.now(),
    }
  }
}

export function startDemoSimulator(intervalMs = 5000) {
  const stop = () => clearInterval(id)
  const id = setInterval(advanceDemoLocations, intervalMs)
  advanceDemoLocations()
  return stop
}