import { useEffect, useMemo, useRef, useState } from 'react'
import BusMap from '../maps/BusMap'
import StatusBadge from '../components/StatusBadge'
import { freshnessStatus, formatLastUpdated } from '../services/locationSimulator'
import { startTracking, stopTracking, pushLocation } from '../services/api'

const GPS_SEND_INTERVAL_MS = Number(import.meta.env.VITE_GPS_SEND_INTERVAL_MS || 5000)

function geolocationAvailable() {
  return typeof navigator !== 'undefined' && typeof navigator.geolocation?.watchPosition === 'function'
}

export default function DriverDashboard({ user, state, mode = 'local-demo' }) {
  const { buses = [], routes = [], stops = [], locations = {}, drivers = [] } = state || {}

  const liveDriver = useMemo(() => drivers.find((driver) => driver.userId === user?.userId) || null, [drivers, user])
  // In local demo the store holds the latest admin assignment; with a backend the API profile is authoritative.
  const assignedBusId = mode === 'local-demo'
    ? liveDriver?.assignedBusId ?? user?.assignedBusId ?? null
    : user?.assignedBusId ?? liveDriver?.assignedBusId ?? null
  const assignedBus = useMemo(() => buses.find((bus) => bus.busId === assignedBusId) || null, [buses, assignedBusId])
  const assignedRoute = useMemo(() => routes.find((route) => route.routeId === assignedBus?.routeId) || null, [routes, assignedBus])
  const routeStops = useMemo(() => {
    if (!assignedRoute) return []
    const byId = new Map(stops.map((stop) => [stop.stopId, stop]))
    return assignedRoute.stopIds.map((id) => byId.get(id)).filter(Boolean)
  }, [assignedRoute, stops])
  const location = assignedBus ? locations[assignedBus.busId] : null
  const freshness = freshnessStatus(location?.updatedAt)
  const serverTracking = Boolean(location?.tracking)

  const [permission, setPermission] = useState('unknown') // unknown | granted | denied | unsupported
  const [isSharing, setIsSharing] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [error, setError] = useState('')
  const [useRealGps, setUseRealGps] = useState(true)
  const watchIdRef = useRef(null)
  const lastGpsSentRef = useRef(0)

  useEffect(() => {
    if (!geolocationAvailable()) setPermission('unsupported')
  }, [])

  // In simulation modes, a bus marked as tracking is already moving in the demo.
  useEffect(() => {
    if (mode !== 'firebase') setIsSharing(serverTracking)
  }, [serverTracking, mode])

  function clearWatch() {
    if (watchIdRef.current != null && typeof navigator.geolocation?.clearWatch === 'function') {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }
    watchIdRef.current = null
  }

  useEffect(() => () => clearWatch(), [])

  async function handleStart() {
    setError('')
    setStatusMsg('')
    if (!assignedBus) {
      setError('No bus is assigned to this driver. Ask an administrator to assign a bus.')
      return
    }
    if (user?.role !== 'driver') {
      setError('Only a driver account can start tracking.')
      return
    }

    try {
      await startTracking(assignedBus.busId, { role: 'driver', userId: user.userId })
      setIsSharing(true)
      lastGpsSentRef.current = 0
      setStatusMsg('Tracking is active. Location sharing is enabled for this assigned bus.')
    } catch (e) {
      setError(e.message || 'Failed to start tracking.')
      return
    }

    if (useRealGps && geolocationAvailable()) {
      clearWatch()
      setStatusMsg('Tracking active. Requesting GPS permission...')
      try {
        watchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          setPermission('granted')
          const now = Date.now()
          // Limit network writes even if the device reports GPS on every second.
          if (now - lastGpsSentRef.current < GPS_SEND_INTERVAL_MS) return
          lastGpsSentRef.current = now

          const coords = pos.coords
          try {
            await pushLocation(
              assignedBus.busId,
              {
                latitude: Number(coords.latitude.toFixed(6)),
                longitude: Number(coords.longitude.toFixed(6)),
                accuracy: Math.round(coords.accuracy || 0),
                heading: coords.heading == null || Number.isNaN(coords.heading) ? undefined : coords.heading,
                speedKmh: coords.speed != null && coords.speed >= 0 ? Number((coords.speed * 3.6).toFixed(1)) : undefined,
                source: 'browser-geolocation',
              },
              { role: 'driver', userId: user.userId },
            )
            setError('')
            setStatusMsg('Tracking active. Real GPS location sent.')
          } catch (e) {
            setError(`GPS captured but update failed: ${e.message}`)
          }
        },
        (err) => {
          if (err?.code === 1) setPermission('denied')
          const fallback = mode === 'firebase' ? '' : ' Demo simulation continues for this demo.'
          setError(
            err?.code === 1
              ? `Location permission denied. Real GPS will not be shared.${fallback}`
              : `GPS error: ${err?.message || 'Unable to read location.'}${fallback}`,
          )
          setStatusMsg(mode === 'firebase' ? 'Tracking is active, but no GPS updates are arriving.' : 'Tracking active (demo simulation). Real GPS unavailable.')
        },
          { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
        )
      } catch (e) {
        setPermission('unsupported')
        setError(`GPS error: ${e?.message || 'Unable to start location watch.'}`)
      }
    } else {
      setPermission(useRealGps ? 'unsupported' : 'unknown')
      setStatusMsg(
        mode === 'firebase'
          ? 'Tracking is active. This browser cannot read GPS, so no location will be sent.'
          : 'Tracking active (demo simulation mode).',
      )
    }
  }

  async function handleStop() {
    setError('')
    if (!assignedBus) return
    try {
      await stopTracking(assignedBus.busId, { role: 'driver', userId: user.userId })
      clearWatch()
      setIsSharing(false)
      setStatusMsg('Tracking stopped. Location sharing is off.')
    } catch (e) {
      setError(e.message || 'Failed to stop tracking.')
    }
  }

  const gpsStatusLabel = {
    unknown: 'Not requested',
    granted: 'Granted',
    denied: 'Denied',
    unsupported: 'Not supported in this browser',
  }[permission]

  const trackingLabel = isSharing
    ? 'Tracking active'
    : serverTracking
      ? 'Marked active; not sending from this device'
      : 'Tracking off'
  const trackingBadge = isSharing ? 'live' : serverTracking ? 'stale' : 'unknown'
  const canStop = isSharing || serverTracking

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <h2 className="text-base font-semibold text-slate-900">Driver dashboard</h2>
            <p className="mt-1 text-sm text-slate-500">Share location only while you are on duty and tracking is active.</p>

            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Driver</dt><dd className="font-medium text-slate-900">{user?.name}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Driver ID</dt><dd className="text-slate-900">{user?.userId}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Assigned bus</dt><dd className="text-slate-900">{assignedBus ? `${assignedBus.busNumber} (${assignedBus.busId})` : 'None'}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Route</dt><dd className="text-right text-slate-900">{assignedRoute?.routeName || assignedBus?.routeId || '—'}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">GPS permission</dt><dd className="text-slate-900">{gpsStatusLabel}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Tracking state</dt><dd><StatusBadge level={trackingBadge} label={trackingLabel} /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Last successful update</dt><dd className="text-right text-slate-900">{formatLastUpdated(location?.updatedAt)}</dd></div>
            </dl>

            <div className="mt-4 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200">
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={useRealGps}
                  onChange={(e) => setUseRealGps(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <span className="font-medium text-slate-900">Use real browser GPS when available</span>
                  <span className="block text-xs text-slate-500">
                    {mode === 'firebase'
                      ? 'The browser asks for permission after you press Start tracking. Updates are sent at most every 5 seconds.'
                      : 'If permission is denied or GPS is unavailable, demo simulation can still move the bus for testing.'}
                  </span>
                </span>
              </label>
            </div>

            <div className="mt-4 flex gap-3">
              <button
                onClick={handleStart}
                disabled={isSharing || !assignedBus}
                className="flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
              >
                Start tracking
              </button>
              <button
                onClick={handleStop}
                disabled={!canStop}
                className="flex-1 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              >
                Stop tracking
              </button>
            </div>

            {statusMsg ? <div className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800 ring-1 ring-blue-200" role="status">{statusMsg}</div> : null}
            {error ? <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200" role="alert">{error}</div> : null}
            {!assignedBus ? (
              <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
                No assigned bus. An admin must assign a bus before location sharing can be used.
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <h3 className="text-sm font-semibold text-slate-900">Privacy & safety</h3>
            <ul className="mt-2 space-y-2 text-sm text-slate-600">
              <li>• Share location only when authorized and on duty.</li>
              <li>• Tracking is explicit: use Start/Stop controls.</li>
              <li>• The server checks that you are assigned to the bus before accepting updates.</li>
              <li>• Passengers see last-updated time and stale warnings.</li>
            </ul>
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Assigned bus map</h3>
                <p className="text-sm text-slate-500">
                  {mode === 'firebase'
                    ? 'Shows the latest location received from this bus.'
                    : 'Simulated movement updates every 5 seconds when tracking is on.'}
                </p>
              </div>
              {location ? <StatusBadge level={freshness.level} label={freshness.label} /> : <StatusBadge level="unknown" label="No location" />}
            </div>
            <BusMap
              buses={assignedBus ? [assignedBus] : []}
              locations={locations}
              selectedBusId={assignedBus?.busId}
              routeStops={routeStops}
              routes={routes}
              stops={stops}
              height={520}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <h3 className="text-sm font-semibold text-slate-900">Current location data</h3>
            <p className="mt-1 text-xs text-slate-500">This is the validated shape stored by the backend for the latest update.</p>
            <pre className="mt-3 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
{JSON.stringify(location || { message: 'No location available' }, null, 2)}
            </pre>
          </div>
        </section>
      </div>
    </div>
  )
}
