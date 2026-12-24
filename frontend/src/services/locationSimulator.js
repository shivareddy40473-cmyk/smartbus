import { getState, getStopsForRoute, setBusLocation } from './demoStore'

function toRad(v) {
  return (v * Math.PI) / 180
}

function haversineMeters(a, b) {
  const R = 6371000
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const lat1 = toRad(a.latitude)
  const lat2 = toRad(b.latitude)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

function interpolate(a, b, t) {
  return {
    latitude: a.latitude + (b.latitude - a.latitude) * t,
    longitude: a.longitude + (b.longitude - a.longitude) * t,
  }
}

function bearing(a, b) {
  const y = Math.sin(toRad(b.longitude - a.longitude)) * Math.cos(toRad(b.latitude))
  const x =
    Math.cos(toRad(a.latitude)) * Math.sin(toRad(b.latitude)) -
    Math.sin(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.cos(toRad(b.longitude - a.longitude))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

function nearestSegment(stops, point) {
  if (!stops || stops.length < 2) return { index: 0, t: 0 }
  let best = { index: 0, t: 0, dist: Infinity }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]
    const b = stops[i + 1]
    // project point onto segment in lat/lon space (good enough for demo)
    const dx = b.longitude - a.longitude
    const dy = b.latitude - a.latitude
    const len2 = dx * dx + dy * dy || 1
    let t = ((point.longitude - a.longitude) * dx + (point.latitude - a.latitude) * dy) / len2
    t = Math.max(0, Math.min(1, t))
    const proj = interpolate(a, b, t)
    const dist = haversineMeters(point, proj)
    if (dist < best.dist) best = { index: i, t, dist }
  }
  return best
}

/**
 * Advance a bus location along its route for demo purposes.
 * This is NOT real GPS. It only simulates movement when tracking is active.
 */
export function advanceBusLocation(busId, { stepMeters = 120 } = {}) {
  const state = getState()
  const bus = state.buses.find((b) => b.busId === busId)
  if (!bus) return null
  const routeStops = getStopsForRoute(bus.routeId)
  if (routeStops.length < 2) return null
  const loc = state.locations[busId]
  if (!loc || !loc.tracking) return loc || null

  const current = { latitude: loc.latitude, longitude: loc.longitude }
  const seg = nearestSegment(routeStops, current)
  let segIndex = seg.index
  let a = routeStops[segIndex]
  let b = routeStops[segIndex + 1]
  let remaining = stepMeters

  // convert progress t to an actual point on segment, then move toward b
  let point = interpolate(a, b, seg.t)
  while (remaining > 0 && segIndex < routeStops.length - 1) {
    a = routeStops[segIndex]
    b = routeStops[segIndex + 1]
    const segLen = Math.max(1, haversineMeters(a, b))
    const distToB = haversineMeters(point, b)
    if (remaining < distToB) {
      const t = (haversineMeters(a, point) + remaining) / segLen
      point = interpolate(a, b, Math.max(0, Math.min(1, t)))
      remaining = 0
    } else {
      remaining -= distToB
      segIndex += 1
      point = { latitude: b.latitude, longitude: b.longitude }
      if (segIndex >= routeStops.length - 1) break
    }
  }

  // loop back to start for continuous demo
  let nextStopId = routeStops[Math.min(segIndex + 1, routeStops.length - 1)]?.stopId
  let finalPoint = point
  let looped = false
  if (segIndex >= routeStops.length - 1) {
    finalPoint = { latitude: routeStops[0].latitude, longitude: routeStops[0].longitude }
    nextStopId = routeStops[1]?.stopId || routeStops[0].stopId
    looped = true
  }

  const prev = current
  const hdg = bearing(prev, finalPoint)
  const speedKmh = looped ? 0 : 18 + Math.round((Math.abs(Math.sin(Date.now() / 60000)) * 10))

  // Data freshness metadata only; do not overwrite a real browser GPS source.
  return setBusLocation(busId, {
    latitude: Number(finalPoint.latitude.toFixed(6)),
    longitude: Number(finalPoint.longitude.toFixed(6)),
    accuracy: loc.accuracy ?? 20,
    updatedAt: Date.now(),
    tracking: true,
    speedKmh,
    heading: Math.round(hdg),
    nextStopId,
  })
}

export function distanceMeters(a, b) {
  return haversineMeters(a, b)
}

export function estimateEtaMinutes(busLocation, stop) {
  if (!busLocation || !stop) return null
  if (!busLocation.tracking) return null
  const speedKmh = Number(busLocation.speedKmh)
  if (!speedKmh || speedKmh < 5) return null
  const meters = haversineMeters(busLocation, stop)
  const minutes = meters / ((speedKmh * 1000) / 60)
  // crude ETA (straight-line); label as approximate in UI
  return Math.max(1, Math.round(minutes))
}

export function formatLastUpdated(ts) {
  if (!ts) return 'Unknown'
  const d = new Date(ts)
  return d.toLocaleString()
}

export function freshnessStatus(updatedAt, { staleAfterMs = 2 * 60 * 1000 } = {}) {
  if (!updatedAt) return { level: 'unknown', label: 'No location data', ageMs: null }
  const ageMs = Date.now() - Number(updatedAt)
  if (ageMs > staleAfterMs) return { level: 'stale', label: 'Stale location', ageMs }
  return { level: 'live', label: 'Live', ageMs }
}
