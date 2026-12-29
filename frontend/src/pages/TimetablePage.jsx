import { useMemo, useState } from 'react'
import StatCard from '../components/StatCard'
import timetableData from '../data/timetable.json'

function formatClock(time24) {
  if (!time24) return ''
  const [hourText, minute] = time24.split(':')
  const hour = Number(hourText)
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 || 12
  return `${hour12}:${minute} ${suffix}`
}

function matchesRoute(route, q) {
  if (!q) return true
  if (`${route.routeNumber} ${route.area} ${route.routeName}`.toLowerCase().includes(q)) return true
  return route.stops.some(
    (stop) => stop.stopName.toLowerCase().includes(q) || (stop.landmark || '').toLowerCase().includes(q),
  )
}

function RouteStopsTable({ route, highlight = '' }) {
  const q = highlight.trim().toLowerCase()
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-2 py-2">#</th>
            <th className="px-2 py-2">Stop</th>
            <th className="px-2 py-2">Landmark</th>
            <th className="px-2 py-2">Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {route.stops.map((stop) => {
            const hit = q && (stop.stopName.toLowerCase().includes(q) || (stop.landmark || '').toLowerCase().includes(q))
            return (
              <tr key={`${route.routeId}-${stop.seq}`} className={hit ? 'bg-brand-50/70' : ''}>
                <td className="px-2 py-2 text-slate-500">{stop.seq}</td>
                <td className="px-2 py-2 font-medium text-slate-900">{stop.stopName}</td>
                <td className="px-2 py-2 text-slate-600">{stop.landmark || '—'}</td>
                <td className="whitespace-nowrap px-2 py-2 text-slate-700">{stop.timeLabel || '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function RouteCard({ route, highlight = '' }) {
  const first = route.stops[0]
  const last = route.stops[route.stops.length - 1]
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Route {route.routeNumber}</h3>
          <p className="text-sm text-slate-500">
            {route.area} · {route.stops.length} stops
            {first?.timeLabel ? ` · first pickup ${first.timeLabel}` : ''}
            {last?.timeLabel ? ` · CBIT ${last.timeLabel}` : ''}
          </p>
        </div>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-200">
          {route.routeId}
        </span>
      </div>
      {route.note ? (
        <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">{route.note}</div>
      ) : null}
      <div className="mt-3">
        <RouteStopsTable route={route} highlight={highlight} />
      </div>
    </div>
  )
}

export default function TimetablePage() {
  const routes = timetableData.routes || []
  const [query, setQuery] = useState('')
  const [selectedRouteId, setSelectedRouteId] = useState(routes[0]?.routeId || '')
  const [showAll, setShowAll] = useState(false)

  const totalStops = useMemo(() => routes.reduce((sum, route) => sum + route.stops.length, 0), [routes])

  const pickupWindow = useMemo(() => {
    const times = routes.map((route) => route.stops[0]?.time24).filter(Boolean).sort()
    return times.length ? `${formatClock(times[0])} - ${formatClock(times[times.length - 1])}` : 'N/A'
  }, [routes])

  const campusArrival = useMemo(() => {
    const times = routes.map((route) => route.stops[route.stops.length - 1]?.time24).filter(Boolean).sort()
    return times.length ? formatClock(times[times.length - 1]) : 'N/A'
  }, [routes])

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase()
    return routes.filter((route) => matchesRoute(route, q))
  }, [routes, query])

  const selectedRoute = useMemo(() => {
    if (filteredRoutes.some((route) => route.routeId === selectedRouteId)) {
      return filteredRoutes.find((route) => route.routeId === selectedRouteId)
    }
    return filteredRoutes[0] || routes.find((route) => route.routeId === selectedRouteId) || routes[0] || null
  }, [filteredRoutes, routes, selectedRouteId])

  const routeStopHits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return 0
    return routes.reduce(
      (sum, route) =>
        sum + route.stops.filter((stop) => stop.stopName.toLowerCase().includes(q) || (stop.landmark || '').toLowerCase().includes(q)).length,
      0,
    )
  }, [routes, query])

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
        <h2 className="text-lg font-semibold text-slate-900">{timetableData.title}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Student transport timetable for {timetableData.institution}. All routes end at CBIT. Source:{' '}
          <span className="font-medium text-slate-800">{timetableData.source}</span>.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          The timetable has {routes.length} routes and {totalStops} stops. Times are from the 2019-20 PDF and may differ from current service.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Timetable routes" value={routes.length} hint="From the 2019-20 PDF" />
        <StatCard label="Total stops" value={totalStops} hint="Across all routes" />
        <StatCard label="Pickup window" value={pickupWindow} hint="First pickup times across routes" />
        <StatCard label="Campus arrival" value={campusArrival} hint="Last stop (CBIT) on every route" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <section className="min-w-0 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
            <label htmlFor="timetable-search" className="block text-sm font-medium text-slate-800">
              Search routes or stops
            </label>
            <p className="mt-1 text-xs text-slate-500">Search by route number, area, stop name, or landmark.</p>
            <input
              id="timetable-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. 19, Uppal, Mehdipatnam, Miyapur"
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            {query.trim() ? (
              <p className="mt-2 text-xs text-slate-500">
                {filteredRoutes.length} route{filteredRoutes.length === 1 ? '' : 's'} match. {routeStopHits} stop row
                {routeStopHits === 1 ? '' : 's'} match.
              </p>
            ) : null}
            <div className="mt-3 max-h-[520px] space-y-2 overflow-auto pr-1">
              {filteredRoutes.length === 0 ? (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500 ring-1 ring-slate-200">
                  No routes match "{query}".
                </div>
              ) : (
                filteredRoutes.map((route) => {
                  const selected = selectedRoute?.routeId === route.routeId
                  const first = route.stops[0]
                  return (
                    <button
                      key={route.routeId}
                      onClick={() => {
                        setSelectedRouteId(route.routeId)
                        setShowAll(false)
                      }}
                      className={`w-full rounded-lg border p-3 text-left transition ${
                        selected ? 'border-brand-300 bg-brand-50 ring-1 ring-brand-200' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">Route {route.routeNumber}</div>
                          <div className="text-xs text-slate-500">
                            {route.area} · {route.stops.length} stops
                          </div>
                        </div>
                        <span className="whitespace-nowrap text-xs text-slate-500">{first?.timeLabel || ''}</span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              {showAll ? `Showing all ${filteredRoutes.length} matching routes` : `Showing route ${selectedRoute?.routeNumber || ''}`}
            </p>
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {showAll ? 'Show one route' : 'Show all routes'}
            </button>
          </div>

          {showAll ? (
            filteredRoutes.map((route) => <RouteCard key={route.routeId} route={route} highlight={query} />)
          ) : selectedRoute ? (
            <RouteCard route={selectedRoute} highlight={query} />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-panel">
              No timetable data is available.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
