export const STOPS = [
  { stopId: 'STOP001', name: 'Central Station', latitude: 15.8281, longitude: 78.0373, landmark: 'Main terminal' },
  { stopId: 'STOP002', name: 'City Market', latitude: 15.8168, longitude: 78.0425, landmark: 'Market circle' },
  { stopId: 'STOP003', name: 'Government Hospital', latitude: 15.8062, longitude: 78.0488, landmark: 'Hospital gate' },
  { stopId: 'STOP004', name: 'Engineering College', latitude: 15.7925, longitude: 78.0562, landmark: 'College main road' },
  { stopId: 'STOP005', name: 'Railway Junction', latitude: 15.7803, longitude: 78.0618, landmark: 'Junction entrance' },
  { stopId: 'STOP006', name: 'Bus Depot', latitude: 15.7684, longitude: 78.0701, landmark: 'Depot' },
  { stopId: 'STOP007', name: 'Airport Road', latitude: 15.7542, longitude: 78.0815, landmark: 'Airport junction' },
  { stopId: 'STOP008', name: 'Tech Park', latitude: 15.7411, longitude: 78.0922, landmark: 'Tech park gate' },
]

export const ROUTES = [
  {
    routeId: 'R001',
    routeName: 'Central Station - Tech Park',
    startStopId: 'STOP001',
    endStopId: 'STOP008',
    stopIds: ['STOP001', 'STOP002', 'STOP003', 'STOP004', 'STOP005', 'STOP006', 'STOP007', 'STOP008'],
  },
  {
    routeId: 'R002',
    routeName: 'Railway Junction - City Market',
    startStopId: 'STOP005',
    endStopId: 'STOP002',
    stopIds: ['STOP005', 'STOP004', 'STOP003', 'STOP002'],
  },
]

export const BUSES = [
  {
    busId: 'BUS101',
    busNumber: 'AP39 Z 1234',
    routeId: 'R001',
    status: 'active',
    capacity: 45,
    driverId: 'DRV001',
  },
  {
    busId: 'BUS102',
    busNumber: 'AP39 Z 5678',
    routeId: 'R001',
    status: 'active',
    capacity: 40,
    driverId: 'DRV002',
  },
  {
    busId: 'BUS201',
    busNumber: 'AP39 Y 2468',
    routeId: 'R002',
    status: 'inactive',
    capacity: 32,
    driverId: null,
  },
]

export const DRIVERS = [
  { userId: 'DRV001', name: 'Ravi Kumar', email: 'ravi.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS101' },
  { userId: 'DRV002', name: 'Sita Devi', email: 'sita.driver@smartbus.demo', role: 'driver', assignedBusId: 'BUS102' },
  { userId: 'DRV003', name: 'Unassigned Driver', email: 'unassigned@smartbus.demo', role: 'driver', assignedBusId: null },
]

export const ADMIN = { userId: 'ADM001', name: 'Admin User', email: 'admin@smartbus.demo', role: 'admin' }
export const PASSENGER = { userId: 'USR001', name: 'Passenger', email: 'passenger@smartbus.demo', role: 'passenger' }

// initial simulated positions (near first stops on each route)
export const INITIAL_LOCATIONS = {
  BUS101: {
    busId: 'BUS101',
    latitude: 15.8260,
    longitude: 78.0385,
    accuracy: 18,
    updatedAt: Date.now(),
    tracking: true,
    speedKmh: 22,
    nextStopId: 'STOP002',
  },
  BUS102: {
    busId: 'BUS102',
    latitude: 15.8000,
    longitude: 78.0525,
    accuracy: 25,
    updatedAt: Date.now() - 90 * 1000,
    tracking: true,
    speedKmh: 18,
    nextStopId: 'STOP004',
  },
  BUS201: {
    busId: 'BUS201',
    latitude: 15.7803,
    longitude: 78.0618,
    accuracy: 40,
    updatedAt: Date.now() - 20 * 60 * 1000,
    tracking: false,
    speedKmh: 0,
    nextStopId: 'STOP005',
  },
}
