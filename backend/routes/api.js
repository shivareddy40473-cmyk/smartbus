import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth.js'
import {
  listBuses,
  getBusById,
  listRoutes,
  getRouteById,
  getLocation,
  updateLocation,
  startTracking,
  stopTracking,
  adminOverview,
  createBus,
  updateBus,
  deleteBus,
  listDrivers,
  upsertDriver,
  listStops,
  upsertStop,
  upsertRoute,
  createAssignment,
  me,
  registerProfile,
  demoLogin,
} from '../controllers/storeController.js'
import { getTimetable } from '../controllers/timetableController.js'
import { getServices } from '../controllers/servicesController.js'

const router = Router()

// Public read endpoints. They return only non-sensitive bus, route and stop data.
router.get('/buses', listBuses)
router.get('/buses/:id', getBusById)
router.get('/routes', listRoutes)
router.get('/routes/:id', getRouteById)
router.get('/stops', listStops)
router.get('/timetable', getTimetable)
router.get('/services', getServices)
router.get('/buses/:id/location', getLocation)

// Driver-only tracking endpoints. The controller verifies bus assignment.
router.post('/buses/:id/location', requireAuth, requireRole('driver'), updateLocation)
router.post('/buses/:id/tracking/start', requireAuth, requireRole('driver'), startTracking)
router.post('/buses/:id/tracking/stop', requireAuth, requireRole('driver'), stopTracking)

// Admin-only management endpoints.
router.get('/admin/overview', requireAuth, requireRole('admin'), adminOverview)
router.get('/admin/drivers', requireAuth, requireRole('admin'), listDrivers)
router.post('/admin/drivers', requireAuth, requireRole('admin'), upsertDriver)
router.get('/admin/stops', requireAuth, requireRole('admin'), listStops)
router.post('/admin/stops', requireAuth, requireRole('admin'), upsertStop)
router.post('/admin/routes', requireAuth, requireRole('admin'), upsertRoute)
router.post('/admin/buses', requireAuth, requireRole('admin'), createBus)
router.put('/admin/buses/:id', requireAuth, requireRole('admin'), updateBus)
router.delete('/admin/buses/:id', requireAuth, requireRole('admin'), deleteBus)
router.post('/admin/assignments', requireAuth, requireRole('admin'), createAssignment)

// Auth helpers. Firebase clients sign in with the Firebase SDK and send the ID token.
router.get('/auth/me', requireAuth, me)
router.post('/auth/register', requireAuth, registerProfile)
router.post('/auth/login', demoLogin)

export default router
