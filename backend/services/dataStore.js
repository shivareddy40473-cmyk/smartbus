/**
 * In-memory demo data store for the SmartBus API.
 * Replace with Firebase Realtime Database / Firestore in production.
 */
const now = Date.now()

const stops = [
  { stopId: 'STOP001', name: 'Central Station', latitude: 15.8281, longitude: 78.0373, landmark: 'Main terminal' },
  { stopId: 'STOP002', name: 'City Market', latitude: 15.8168, longitude: 78.0425, landmark: 'Market circle' },
  { stopId: 'STOP003', name: 'Government Hospital', latitude: 15.8062, longitude: 78.0488, landmark: 'Hospital gate' },
  { stopId: 'STOP004', name: 'Engineering College', latitude: 15.7925, longitude: 78.0562, landmark: 'College main road' },
  { stopId: 'STOP005', name: 'Railway Junction', latitude: 15.7803, longitude: 78.0618, landmark: 'Junction entrance' },
  { stopId: 'STOP006', name: 'Bus Depot', latitude: 15.7684, longitude: 78.0701, landmark: 'Depot' },
  { stopId: 'STOP007', name: 'Airport Road', latitude: 15.7542, longitude: 78.0815, landmark: 'Airport junction' },
  { stopId: 'STOP008', name: 'Tech Park', latitude: 15.7411, longitude: 78.0922, landmark: 'Tech park gate' },
]

const routes = [
  { routeId: 'R001', routeName: 'Central Station - Tech Park', startStopId: 'STOP001', endStopId: 'STOP008', stopIds: ['STOP001', 'STOP002', 'STOP003', 'STOP004', 'STOP005', 'STOP006', 'STOP007', 'STOP008'] },
  { routeId: 'R002', routeName: 'Railway Junction - City Market', startStopId: 'STOP005', endStopId: 'STOP002', stopIds: ['STOP005', 'STOP004', 'STOP003', 'STOP002'] },
]

const buses = [
  { busId: 'BUS101', busNumber: 'AP39 Z 1234', routeId: 'R001', status: 'active', capacity: 45, driverId: 'DRV001' },
  { busId: 'BUS102', busNumber: 'AP39 Z 5678', routeId: 'R001', status: 'active', capacity: 40, driverId: 'DRV002' },
  { busId: 'BUS201', busNumber: 'AP39 Y 2468', routeId: 'R002', status: 'inactive', capacity: 32, driverId: null },
]

const drivers = [
  { userId: 'DRV001', name: 'Ravi Kumar', email: 'ravi.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS101' },
  { userId: 'DRV002', name: 'Sita Devi', email: 'sita.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS102' },
  { userId: 'DRV003', name: 'Unassigned Driver', email: 'unassigned@smartbus.demo', role: 'driver', assignedBusId: null },
]

const locations = {
  BUS101: { busId: 'BUS101', latitude: 15.8260, longitude: 78.0385, accuracy: 18, updatedAt: now, tracking: true, speedKmh: 22, nextStopId: 'STOP002' },
  BUS102: { busId: 'BUS102', latitude: 15.8, longitude: 78.0525, accuracy: 25, updatedAt: now - 90000, tracking: true, speedKmh: 18, nextStopId: 'STOP004' },
  BUS201: { busId: 'BUS201', latitude: 15.7803, longitude: 78.0618, accuracy: 40, updatedAt: now - 20 * 60 * 1000, tracking: false, speedKmh: 0, nextStopId: 'STOP005' },
}

const users = [
  { userId: 'ADM001', name: 'Admin User', email: 'admin@smartbus.demo', role: 'admin' },
  { userId: 'USR001', name: 'Passenger', email: 'passenger@smartbus.demo', role: 'passenger' },
  { userId: 'DRV001', name: 'Ravi Kumar', email: 'ravi.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS101' },
  { userId: 'DRV002', name: 'Sita Devi', email: 'sita.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS102' },
  { userId: 'DRV003', name: 'Unassigned Driver', email: 'unassigned@smartbus.demo', role: 'driver', assignedBusId: null },
]

export const db = { buses, routes, stops, drivers, users, locations }

export function getBus(busId) { return buses.find((b) => b.busId === busId) || null }
export function getRoute(routeId) { return routes.find((r) => r.routeId === routeId) || null }
export function getDriver(userId) { return drivers.find((d) => d.userId === userId) || null }
export function getRouteStops(routeId) {
  const route = getRoute(routeId)
  if (!route) return []
  const byId = new Map(stops.map((s) => [s.stopId, s]))
  return route.stopIds.map((id) => byId.get(id)).filter(Boolean)
}

export function upsertById(list, idKey, item) {
  const idx = list.findIndex((x) => x[idKey] === item[idKey])
  if (idx >= 0) list[idx] = { ...list[idx], ...item }
  else list.push(item)
  return list.find((x) => x[idKey] === item[idKey])
}

export function removeById(list, idKey, id) {
  const idx = list.findIndex((x) => x[idKey] === id)
  if (idx >= 0) list.splice(idx, 1)
}

export function assignDriverToBus(driverId, busId) {
  for (const d of drivers) {
    if (d.userId === driverId) d.assignedBusId = busId || null
    else if (busId && d.assignedBusId === busId) d.assignedBusId = null
  }
  for (const b of buses) {
    if (b.busId === busId) b.driverId = driverId || null
    else if (b.driverId === driverId) b.driverId = null
  }
}
