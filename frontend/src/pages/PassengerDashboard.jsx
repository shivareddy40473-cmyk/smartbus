import { useEffect, useMemo, useState } from 'react'
import BusMap from '../maps/BusMap'
import StatusBadge from '../components/StatusBadge'
import StatCard from '../components/StatCard'
import ServicesExplorer, { allServices as busServices, servicesSource } from '../components/ServicesExplorer'
import { estimateEtaMinutes, formatLastUpdated, freshnessStatus } from '../services/locationSimulator'

function formatAge(ageMs) {
  if (ageMs == null) return 'N/A'
  const s = Math.max(0, Math.floor(ageMs / 1000))
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  return `${h}h ${m % 60}m ago`
}

export default function PassengerDashboard({ state }) {
  const { buses = [], routes = [], stops = [], locations = {} } = state || {}
  const [query, setQuery] = useState('')
  const [selectedBusId, setSelectedBusId] = useState(buses[0]?.busId || '')

  useEffect(() => {
    if (!selectedBusId && buses.length) setSelectedBusId(buses[0].busId)
  }, [buses, selectedBusId])

  const filteredBuses = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return buses
    return buses.filter((b) => {
      const route = routes.find((r) => r.routeId === b.routeId)
      return (
        b.busNumber.toLowerCase().includes(q) ||
        b.busId.toLowerCase().includes(q) ||
        (route?.routeName || '').toLowerCase().includes(q) ||
        (b.routeId || '').toLowerCase().includes(q)
      )
    })
  }, [buses, routes, query])

  useEffect(() => {
    if (filteredBuses.length && !filteredBuses.some((b) => b.busId === selectedBusId)) {
      setSelectedBusId(filteredBuses[0].busId)
    }
  }, [filteredBuses, selectedBusId])

  const selectedBus = useMemo(() => buses.find((b) => b.busId === selectedBusId) || filteredBuses[0] || buses[0] || null, [buses, filteredBuses, selectedBusId])
  const selectedRoute = useMemo(() => routes.find((r) => r.routeId === selectedBus?.routeId) || null, [routes, selectedBus])
  const routeStops = useMemo(() => {
    if (!selectedRoute) return []
    const byId = new Map(stops.map((s) => [s.stopId, s]))
    return selectedRoute.stopIds.map((id) => byId.get(id)).filter(Boolean)
  }, [selectedRoute, stops])
  const selectedLocation = selectedBus ? locations[selectedBus.busId] : null
  const freshness = freshnessStatus(selectedLocation?.updatedAt)

  const etaToEnd = useMemo(() => {
    if (!selectedLocation || !routeStops.length) return null
    const endStop = routeStops[routeStops.length - 1]
    return estimateEtaMinutes(selectedLocation, endStop)
  }, [selectedLocation, routeStops])

  const activeCount = buses.filter((b) => b.status === 'active').length
  const liveCount = buses.filter((b) => freshnessStatus(locations[b.busId]?.updatedAt).level === 'live').length

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered buses" value={buses.length} hint="In demo dataset" />
        <StatCard label="Active buses" value={activeCount} hint="Status marked active" />
        <StatCard label="Live locations" value={liveCount} hint="Updated within 2 minutes" />
        <StatCard label="Selected bus ETA" value={etaToEnd ? `~${etaToEnd} min` : 'Unavailable'} hint="Approximate, demo only" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <label htmlFor="bus-search" className="block text-sm font-medium text-slate-800">Search bus or route</label>
            <p className="mt-1 text-xs text-slate-500">Search by bus number, bus ID, route name, or route ID.</p>
            <input
              id="bus-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. AP39 Z 1234 or Central Station"
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            <div className="mt-3 max-h-[280px] space-y-2 overflow-auto pr-1">
              {filteredBuses.length === 0 ? (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500 ring-1 ring-slate-200">
                  No buses match "{query}".
                </div>
              ) : (
                filteredBuses.map((bus) => {
                  const route = routes.find((r) => r.routeId === bus.routeId)
                  const loc = locations[bus.busId]
                  const f = freshnessStatus(loc?.updatedAt)
                  const selected = selectedBus?.busId === bus.busId
                  return (
                    <button
                      key={bus.busId}
                      onClick={() => setSelectedBusId(bus.busId)}
                      className={`w-full rounded-lg border p-3 text-left transition ${
                        selected ? 'border-brand-300 bg-brand-50 ring-1 ring-brand-200' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">{bus.busNumber}</div>
                          <div className="text-xs text-slate-500">{bus.busId} · {route?.routeName || bus.routeId}</div>
                        </div>
                        <StatusBadge
                          level={bus.status !== 'active' ? 'inactive' : f.level}
                          label={bus.status !== 'active' ? 'Inactive' : f.label}
                        />
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Bus details</h3>
              {selectedBus ? (
                <StatusBadge
                  level={selectedBus.status !== 'active' ? 'inactive' : freshness.level}
                  label={selectedBus.status !== 'active' ? 'Inactive' : freshness.label}
                />
              ) : null}
            </div>
            {selectedBus ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Bus number</dt><dd className="font-medium text-slate-900">{selectedBus.busNumber}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Bus ID</dt><dd className="text-slate-900">{selectedBus.busId}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Route</dt><dd className="text-right text-slate-900">{selectedRoute?.routeName || selectedBus.routeId}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Status</dt><dd className="capitalize text-slate-900">{selectedBus.status}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Last update</dt><dd className="text-right text-slate-900">{formatLastUpdated(selectedLocation?.updatedAt)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Update age</dt><dd className="text-slate-900">{formatAge(freshness.ageMs)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Coordinates</dt><dd className="text-right text-slate-900">{selectedLocation ? `${selectedLocation.latitude.toFixed(5)}, ${selectedLocation.longitude.toFixed(5)}` : 'Unavailable'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-slate-500">Approx. ETA (end stop)</dt><dd className="text-slate-900">{etaToEnd ? `~${etaToEnd} min` : 'Unavailable'}</dd></div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Select a bus to see details.</p>
            )}
            {freshness.level === 'stale' && (
              <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">
                Location is stale. Showing the last known position; do not treat this as live.
              </div>
            )}
            {!selectedLocation && (
              <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 ring-1 ring-slate-200">
                No location data is available for this bus yet.
              </div>
            )}
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Live map</h2>
                <p className="text-sm text-slate-500">OpenStreetMap tiles with Leaflet. Markers update as demo locations change.</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-teal-600"></span>Live/selected</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-600"></span>Stale</span>
              </div>
            </div>
            <BusMap
              buses={filteredBuses}
              locations={locations}
              selectedBusId={selectedBus?.busId}
              onSelectBus={setSelectedBusId}
              routeStops={routeStops}
              routes={routes}
              stops={stops}
              height={520}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Route & stops</h3>
                <p className="text-sm text-slate-500">
                  {selectedRoute ? `${selectedRoute.routeName} (${selectedRoute.routeId})` : 'No route selected'}
                </p>
              </div>
              {etaToEnd ? <div className="text-sm text-slate-600">Approx. ETA to end: <span className="font-medium text-slate-900">~{etaToEnd} min</span></div> : null}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-2">#</th>
                    <th className="px-2 py-2">Stop</th>
                    <th className="px-2 py-2">Stop ID</th>
                    <th className="px-2 py-2">Landmark</th>
                    <th className="px-2 py-2">Approx. ETA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {routeStops.map((stop, idx) => {
                    const eta = estimateEtaMinutes(selectedLocation, stop)
                    const isNext = selectedLocation?.nextStopId === stop.stopId
                    return (
                      <tr key={stop.stopId} className={isNext ? 'bg-brand-50/60' : ''}>
                        <td className="px-2 py-2 text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-2 font-medium text-slate-900">
                          {stop.name}
                          {isNext ? <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700">Next</span> : null}
                        </td>
                        <td className="px-2 py-2 text-slate-600">{stop.stopId}</td>
                        <td className="px-2 py-2 text-slate-600">{stop.landmark || '—'}</td>
                        <td className="px-2 py-2 text-slate-700">{eta ? `~${eta} min` : 'Unavailable'}</td>
                      </tr>
                    )
                  })}
                  {routeStops.length === 0 && (
                    <tr><td colSpan={5} className="px-2 py-4 text-sm text-slate-500">No stops found for this route.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">ETAs are rough straight-line estimates based on demo speed. Do not treat as guaranteed arrival times.</p>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-900">All bus services</h2>
          <p className="text-sm text-slate-500">
            All {busServices.length} bus services with destinations and departure times. Source:{' '}
            <span className="font-medium text-slate-700">{servicesSource}</span>.
          </p>
        </div>
        <ServicesExplorer idPrefix="passenger-service" />
      </section>
    </div>
  )
}
