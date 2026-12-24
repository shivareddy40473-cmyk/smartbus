import { useMemo, useState } from 'react'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import { freshnessStatus, formatLastUpdated } from '../services/locationSimulator'
import { saveBus, removeBus, saveDriver, saveRoute, saveStop, assignDriver, refreshData } from '../services/api'

function emptyBus() {
  return { busId: '', busNumber: '', routeId: '', status: 'active', capacity: 40, driverId: '', _exists: false }
}
function emptyDriver() {
  return { userId: '', name: '', email: '', role: 'driver', assignedBusId: '', password: '', _exists: false }
}
function emptyRoute() {
  return { routeId: '', routeName: '', startStopId: '', endStopId: '', stopIdsText: '' }
}
function emptyStop() {
  return { stopId: '', name: '', latitude: '', longitude: '', landmark: '' }
}

export default function AdminDashboard({ state, mode = 'local-demo' }) {
  const { buses = [], drivers = [], routes = [], stops = [], locations = {} } = state || {}
  const [busForm, setBusForm] = useState(emptyBus())
  const [driverForm, setDriverForm] = useState(emptyDriver())
  const [routeForm, setRouteForm] = useState(emptyRoute())
  const [stopForm, setStopForm] = useState(emptyStop())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const activeTracking = useMemo(() => buses.filter((bus) => locations[bus.busId]?.tracking).length, [buses, locations])
  const needsNewDriverPassword = mode === 'firebase' && !driverForm._exists

  async function runAction(action, successMessage) {
    setErr('')
    setMsg('')
    setBusy(true)
    try {
      await action()
      refreshData()
      setMsg(successMessage)
      return true
    } catch (error) {
      setErr(error?.message || 'Action failed.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function onSaveBus(e) {
    e.preventDefault()
    if (!busForm.busId.trim() || !busForm.busNumber.trim() || !busForm.routeId) {
      setErr('Bus ID, bus number, and route are required.')
      return
    }
    const saved = await runAction(
      () =>
        saveBus({
          busId: busForm.busId.trim(),
          busNumber: busForm.busNumber.trim(),
          routeId: busForm.routeId,
          status: busForm.status,
          capacity: Number(busForm.capacity) || 0,
          driverId: busForm.driverId || null,
          _exists: Boolean(busForm._exists),
        }),
      busForm._exists ? 'Bus updated.' : 'Bus saved.',
    )
    if (saved) setBusForm(emptyBus())
  }

  async function onSaveDriver(e) {
    e.preventDefault()
    if (!driverForm.userId.trim() || !driverForm.name.trim()) {
      setErr('Driver ID and name are required.')
      return
    }
    if (needsNewDriverPassword && driverForm.password.length < 6) {
      setErr('Enter a password of at least 6 characters for the new driver account.')
      return
    }
    const saved = await runAction(
      () =>
        saveDriver({
          userId: driverForm.userId.trim(),
          name: driverForm.name.trim(),
          email: driverForm.email.trim(),
          role: 'driver',
          assignedBusId: driverForm.assignedBusId || null,
          ...(driverForm.password ? { password: driverForm.password } : {}),
        }),
      driverForm._exists ? 'Driver updated.' : 'Driver saved.',
    )
    if (saved) setDriverForm(emptyDriver())
  }

  async function onSaveRoute(e) {
    e.preventDefault()
    if (!routeForm.routeId.trim() || !routeForm.routeName.trim()) {
      setErr('Route ID and name are required.')
      return
    }
    const stopIds = routeForm.stopIdsText.split(',').map((id) => id.trim()).filter(Boolean)
    if (stopIds.length < 2) {
      setErr('Provide at least 2 stop IDs (comma-separated).')
      return
    }
    const saved = await runAction(
      () =>
        saveRoute({
          routeId: routeForm.routeId.trim(),
          routeName: routeForm.routeName.trim(),
          startStopId: stopIds[0],
          endStopId: stopIds[stopIds.length - 1],
          stopIds,
        }),
      'Route saved.',
    )
    if (saved) setRouteForm(emptyRoute())
  }

  async function onSaveStop(e) {
    e.preventDefault()
    const lat = Number(stopForm.latitude)
    const lon = Number(stopForm.longitude)
    if (!stopForm.stopId.trim() || !stopForm.name.trim()) {
      setErr('Stop ID and name are required.')
      return
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      setErr('Latitude and longitude must be numbers.')
      return
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      setErr('Coordinates out of range.')
      return
    }
    const saved = await runAction(
      () =>
        saveStop({
          stopId: stopForm.stopId.trim(),
          name: stopForm.name.trim(),
          latitude: lat,
          longitude: lon,
          landmark: stopForm.landmark.trim(),
        }),
      'Stop saved.',
    )
    if (saved) setStopForm(emptyStop())
  }

  async function onAssign(driverId, busId) {
    await runAction(() => assignDriver(driverId, busId || null), 'Driver assignment updated.')
  }

  async function onRemoveBus(busId) {
    const removed = await runAction(() => removeBus(busId), 'Bus removed.')
    if (removed && busForm.busId === busId) setBusForm(emptyBus())
  }

  const inputClass = 'rounded-lg border border-slate-300 px-3 py-2 text-sm'

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Buses" value={buses.length} />
        <StatCard label="Drivers" value={drivers.length} />
        <StatCard label="Routes" value={routes.length} />
        <StatCard label="Stops" value={stops.length} />
        <StatCard label="Tracking active" value={activeTracking} hint="Buses marked as tracking" />
      </div>

      {(msg || err) && (
        <div className={`rounded-lg p-3 text-sm ring-1 ${err ? 'bg-rose-50 text-rose-800 ring-rose-200' : 'bg-emerald-50 text-emerald-800 ring-emerald-200'}`} role={err ? 'alert' : 'status'}>
          {err || msg}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
          <h2 className="text-base font-semibold text-slate-900">Bus management</h2>
          <p className="mt-1 text-sm text-slate-500">
            {busForm._exists ? `Editing ${busForm.busId}.` : 'Create a bus, or use Edit in the table to change one.'}
          </p>
          <form onSubmit={onSaveBus} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input aria-label="Bus ID" className={`${inputClass} ${busForm._exists ? 'bg-slate-100 text-slate-500' : ''}`} placeholder="Bus ID (e.g. BUS103)" value={busForm.busId} readOnly={busForm._exists} onChange={(e) => setBusForm({ ...busForm, busId: e.target.value })} />
            <input aria-label="Bus number" className={inputClass} placeholder="Bus number" value={busForm.busNumber} onChange={(e) => setBusForm({ ...busForm, busNumber: e.target.value })} />
            <select aria-label="Bus route" className={inputClass} value={busForm.routeId} onChange={(e) => setBusForm({ ...busForm, routeId: e.target.value })}>
              <option value="">Select route</option>
              {routes.map((route) => <option key={route.routeId} value={route.routeId}>{route.routeId} - {route.routeName}</option>)}
            </select>
            <select aria-label="Bus status" className={inputClass} value={busForm.status} onChange={(e) => setBusForm({ ...busForm, status: e.target.value })}>
              <option value="active">active</option>
              <option value="inactive">inactive</option>
            </select>
            <input aria-label="Bus capacity" className={inputClass} placeholder="Capacity" type="number" min="0" value={busForm.capacity} onChange={(e) => setBusForm({ ...busForm, capacity: e.target.value })} />
            <select aria-label="Assigned driver" className={inputClass} value={busForm.driverId} onChange={(e) => setBusForm({ ...busForm, driverId: e.target.value })}>
              <option value="">No driver</option>
              {drivers.map((driver) => <option key={driver.userId} value={driver.userId}>{driver.name} ({driver.userId})</option>)}
            </select>
            <div className="flex gap-2 sm:col-span-2">
              <button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-slate-300">
                {busForm._exists ? 'Update bus' : 'Save bus'}
              </button>
              {busForm._exists ? (
                <button type="button" onClick={() => setBusForm(emptyBus())} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  Cancel edit
                </button>
              ) : null}
            </div>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-2 py-2">Bus</th><th className="px-2 py-2">Route</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Location</th><th className="px-2 py-2">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {buses.map((bus) => {
                  const loc = locations[bus.busId]
                  const f = freshnessStatus(loc?.updatedAt)
                  return (
                    <tr key={bus.busId}>
                      <td className="px-2 py-2"><div className="font-medium text-slate-900">{bus.busNumber}</div><div className="text-xs text-slate-500">{bus.busId}</div></td>
                      <td className="px-2 py-2 text-slate-700">{bus.routeId}</td>
                      <td className="px-2 py-2"><StatusBadge level={bus.status !== 'active' ? 'inactive' : f.level} label={bus.status !== 'active' ? 'Inactive' : f.label} /></td>
                      <td className="px-2 py-2 text-xs text-slate-500">{loc ? formatLastUpdated(loc.updatedAt) : 'No data'}</td>
                      <td className="px-2 py-2">
                        <div className="flex gap-2">
                          <button
                            className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                            onClick={() => setBusForm({ busId: bus.busId, busNumber: bus.busNumber, routeId: bus.routeId, status: bus.status, capacity: bus.capacity, driverId: bus.driverId || '', _exists: true })}
                          >
                            Edit
                          </button>
                          <button disabled={busy} className="rounded border border-rose-200 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 disabled:opacity-50" onClick={() => onRemoveBus(bus.busId)}>
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
          <h2 className="text-base font-semibold text-slate-900">Driver management & assignments</h2>
          <p className="mt-1 text-sm text-slate-500">Create drivers and assign them to buses. Assignment is required for authorized GPS updates.</p>
          <form onSubmit={onSaveDriver} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input aria-label="Driver ID" className={`${inputClass} ${driverForm._exists ? 'bg-slate-100 text-slate-500' : ''}`} placeholder="Driver ID (e.g. DRV004)" value={driverForm.userId} readOnly={driverForm._exists} onChange={(e) => setDriverForm({ ...driverForm, userId: e.target.value })} />
            <input aria-label="Driver name" className={inputClass} placeholder="Name" value={driverForm.name} onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })} />
            <input aria-label="Driver email" className={`${inputClass} sm:col-span-2`} placeholder="Email" type="email" value={driverForm.email} onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })} />
            <input
              aria-label="Driver password"
              className={`${inputClass} sm:col-span-2`}
              placeholder={needsNewDriverPassword ? 'Temporary password (at least 6 characters)' : 'New password (optional)'}
              type="password"
              autoComplete="new-password"
              value={driverForm.password}
              onChange={(e) => setDriverForm({ ...driverForm, password: e.target.value })}
            />
            <select aria-label="Assign bus to driver" className={`${inputClass} sm:col-span-2`} value={driverForm.assignedBusId} onChange={(e) => setDriverForm({ ...driverForm, assignedBusId: e.target.value })}>
              <option value="">No assigned bus</option>
              {buses.map((bus) => <option key={bus.busId} value={bus.busId}>{bus.busNumber} ({bus.busId})</option>)}
            </select>
            <div className="flex gap-2 sm:col-span-2">
              <button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-slate-300">
                {driverForm._exists ? 'Update driver' : 'Save driver'}
              </button>
              {driverForm._exists ? (
                <button type="button" onClick={() => setDriverForm(emptyDriver())} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  Cancel edit
                </button>
              ) : null}
            </div>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-2 py-2">Driver</th><th className="px-2 py-2">Assigned bus</th><th className="px-2 py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drivers.map((driver) => (
                  <tr key={driver.userId}>
                    <td className="px-2 py-2"><div className="font-medium text-slate-900">{driver.name}</div><div className="text-xs text-slate-500">{driver.userId} · {driver.email}</div></td>
                    <td className="px-2 py-2">
                      <select aria-label={`Assigned bus for ${driver.name}`} disabled={busy} className="w-full rounded border border-slate-300 px-2 py-1 text-sm" value={driver.assignedBusId || ''} onChange={(e) => onAssign(driver.userId, e.target.value || null)}>
                        <option value="">Unassigned</option>
                        {buses.map((bus) => <option key={bus.busId} value={bus.busId}>{bus.busNumber} ({bus.busId})</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-2"><button className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50" onClick={() => setDriverForm({ userId: driver.userId, name: driver.name, email: driver.email || '', role: 'driver', assignedBusId: driver.assignedBusId || '', password: '', _exists: true })}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
          <h2 className="text-base font-semibold text-slate-900">Route management</h2>
          <p className="mt-1 text-sm text-slate-500">Routes define the ordered stop IDs used for map lines and ETA estimation.</p>
          <form onSubmit={onSaveRoute} className="mt-4 grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input aria-label="Route ID" className={inputClass} placeholder="Route ID (e.g. R003)" value={routeForm.routeId} onChange={(e) => setRouteForm({ ...routeForm, routeId: e.target.value })} />
              <input aria-label="Route name" className={inputClass} placeholder="Route name" value={routeForm.routeName} onChange={(e) => setRouteForm({ ...routeForm, routeName: e.target.value })} />
            </div>
            <input aria-label="Route stop IDs" className={inputClass} placeholder="Stop IDs in order (comma-separated, e.g. STOP001,STOP002,STOP003)" value={routeForm.stopIdsText} onChange={(e) => setRouteForm({ ...routeForm, stopIdsText: e.target.value })} />
            <div><button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-slate-300">Save route</button></div>
          </form>
          <div className="mt-4 space-y-2">
            {routes.map((route) => (
              <div key={route.routeId} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{route.routeName}</div>
                    <div className="text-xs text-slate-500">{route.routeId} · {route.stopIds.length} stops</div>
                  </div>
                  <button className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50" onClick={() => setRouteForm({ routeId: route.routeId, routeName: route.routeName, startStopId: route.startStopId, endStopId: route.endStopId, stopIdsText: route.stopIds.join(',') })}>Edit</button>
                </div>
                <div className="mt-2 text-xs text-slate-600">{route.stopIds.join(' → ')}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
          <h2 className="text-base font-semibold text-slate-900">Stop management</h2>
          <p className="mt-1 text-sm text-slate-500">Stops are used for route maps and passenger stop lists.</p>
          <form onSubmit={onSaveStop} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input aria-label="Stop ID" className={inputClass} placeholder="Stop ID" value={stopForm.stopId} onChange={(e) => setStopForm({ ...stopForm, stopId: e.target.value })} />
            <input aria-label="Stop name" className={inputClass} placeholder="Name" value={stopForm.name} onChange={(e) => setStopForm({ ...stopForm, name: e.target.value })} />
            <input aria-label="Stop latitude" className={inputClass} placeholder="Latitude" value={stopForm.latitude} onChange={(e) => setStopForm({ ...stopForm, latitude: e.target.value })} />
            <input aria-label="Stop longitude" className={inputClass} placeholder="Longitude" value={stopForm.longitude} onChange={(e) => setStopForm({ ...stopForm, longitude: e.target.value })} />
            <input aria-label="Stop landmark" className={`${inputClass} sm:col-span-2`} placeholder="Landmark (optional)" value={stopForm.landmark} onChange={(e) => setStopForm({ ...stopForm, landmark: e.target.value })} />
            <div className="sm:col-span-2"><button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:bg-slate-300">Save stop</button></div>
          </form>
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-2 py-2">Stop</th><th className="px-2 py-2">Coords</th><th className="px-2 py-2">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {stops.map((stop) => (
                  <tr key={stop.stopId}>
                    <td className="px-2 py-2"><div className="font-medium text-slate-900">{stop.name}</div><div className="text-xs text-slate-500">{stop.stopId}{stop.landmark ? ` · ${stop.landmark}` : ''}</div></td>
                    <td className="px-2 py-2 text-xs text-slate-600">{stop.latitude.toFixed ? stop.latitude.toFixed(5) : stop.latitude}, {stop.longitude.toFixed ? stop.longitude.toFixed(5) : stop.longitude}</td>
                    <td className="px-2 py-2"><button className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50" onClick={() => setStopForm({ ...stop })}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
