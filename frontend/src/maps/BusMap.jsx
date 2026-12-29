import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMap } from 'react-leaflet'
import L from 'leaflet'

const iconCache = new Map()

// One distinct colour per route, in the order the routes are returned.
const ROUTE_COLORS = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#4d7c0f']

function busIcon({ selected, stale }) {
  const key = `${selected ? 'selected' : 'normal'}-${stale ? 'stale' : 'live'}`
  if (iconCache.has(key)) return iconCache.get(key)

  const color = stale ? '#b45309' : selected ? '#1667b3' : '#0f766e'
  const size = selected ? 38 : 32
  const html = `
    <div style="
      width:${size}px;height:${size}px;border-radius:999px;background:${color};
      border:3px solid white;box-shadow:0 4px 10px rgba(15,23,42,.28);
      display:flex;align-items:center;justify-content:center;color:white;font-size:15px;font-weight:700;">
      🚌
    </div>`
  const icon = L.divIcon({
    html,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
  iconCache.set(key, icon)
  return icon
}

function FitBounds({ points }) {
  const map = useMap()
  // Refit only when the fitted coordinates actually change. Without this,
  // every live location update would restart a map animation while markers move.
  const fitKey = points.map(([lat, lng]) => `${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`).join('|')
  useEffect(() => {
    if (!fitKey) return
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: false })
      return
    }
    const bounds = L.latLngBounds(points)
    map.fitBounds(bounds.pad(0.2), { animate: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey])
  return null
}

export default function BusMap({
  buses = [],
  locations = {},
  selectedBusId,
  onSelectBus,
  routeStops = [],
  routes = [],
  stops = [],
  height = 520,
}) {
  const selectedBus = buses.find((bus) => bus.busId === selectedBusId) || null
  const selectedRouteId = selectedBus?.routeId || null
  const selectedLocation = selectedBusId ? locations[selectedBusId] : null
  const center = selectedLocation
    ? [selectedLocation.latitude, selectedLocation.longitude]
    : routeStops[0]
      ? [routeStops[0].latitude, routeStops[0].longitude]
      : [15.8, 78.05]

  const stopById = useMemo(() => new Map(stops.map((stop) => [stop.stopId, stop])), [stops])

  // Build one shape per route so every route is drawn on the map at the same time.
  const routeShapes = useMemo(() => {
    const shapes = routes
      .map((route, index) => {
        const list = (route.stopIds || []).map((id) => stopById.get(id)).filter(Boolean)
        return {
          routeId: route.routeId,
          routeName: route.routeName || route.routeId,
          color: ROUTE_COLORS[index % ROUTE_COLORS.length],
          stops: list,
          line: list.map((stop) => [stop.latitude, stop.longitude]),
        }
      })
      .filter((shape) => shape.line.length > 1)

    // Fallback for callers that only pass the selected route's stops.
    if (shapes.length === 0 && routeStops.length > 1) {
      shapes.push({
        routeId: selectedRouteId || '__selected__',
        routeName: 'Selected route',
        color: ROUTE_COLORS[0],
        stops: routeStops,
        line: routeStops.map((stop) => [stop.latitude, stop.longitude]),
      })
    }
    return shapes
  }, [routes, stopById, routeStops, selectedRouteId])

  const activeRouteId = routeShapes.some((shape) => shape.routeId === selectedRouteId)
    ? selectedRouteId
    : routeShapes.length === 1
      ? routeShapes[0].routeId
      : null

  const selectedShape = routeShapes.find((shape) => shape.routeId === activeRouteId) || null

  const fitPoints = useMemo(() => {
    const pts = routeShapes.flatMap((shape) => shape.line)
    for (const bus of buses) {
      const loc = locations[bus.busId]
      if (loc && typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
        pts.push([loc.latitude, loc.longitude])
      }
    }
    return pts.length ? pts : [center]
  }, [routeShapes, buses, locations, center])

  const selectedStopIds = useMemo(
    () => new Set((selectedShape?.stops || routeStops).map((stop) => stop.stopId)),
    [selectedShape, routeStops],
  )

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-panel" style={{ height }}>
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={fitPoints} />

        {routeShapes.map((shape) => {
          const selected = shape.routeId === activeRouteId
          return shape.line.length > 1 ? (
            <Polyline
              key={`line-${shape.routeId}`}
              positions={shape.line}
              pathOptions={{
                color: shape.color,
                weight: selected ? 5 : 3,
                opacity: selected ? 0.85 : 0.55,
              }}
            />
          ) : null
        })}

        {routeShapes.flatMap((shape) =>
          shape.stops
            .filter((stop) => !selectedStopIds.has(stop.stopId) || shape.routeId === activeRouteId)
            .map((stop, idx) => {
              const selected = shape.routeId === activeRouteId
              const isTerminal = idx === 0 || idx === shape.stops.length - 1
              return (
                <CircleMarker
                  key={`stop-${shape.routeId}-${stop.stopId}`}
                  center={[stop.latitude, stop.longitude]}
                  radius={selected ? (isTerminal ? 7 : 5) : 4}
                  pathOptions={{
                    color: selected ? '#1e3a8a' : shape.color,
                    fillColor: '#ffffff',
                    fillOpacity: 1,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="text-sm">
                      <div className="font-semibold">{stop.name}</div>
                      <div className="text-slate-600">{stop.stopId}</div>
                      <div className="text-slate-600">Route: {shape.routeName}</div>
                      {stop.landmark ? <div className="text-slate-500">{stop.landmark}</div> : null}
                    </div>
                  </Popup>
                </CircleMarker>
              )
            }),
        )}

        {buses.map((bus) => {
          const loc = locations[bus.busId]
          if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return null
          const stale = Date.now() - Number(loc.updatedAt || 0) > 2 * 60 * 1000
          return (
            <Marker
              key={bus.busId}
              position={[loc.latitude, loc.longitude]}
              icon={busIcon({ selected: bus.busId === selectedBusId, stale })}
              eventHandlers={{ click: () => onSelectBus?.(bus.busId) }}
            >
              <Popup>
                <div className="text-sm">
                  <div className="font-semibold">{bus.busNumber}</div>
                  <div className="text-slate-600">{bus.busId}</div>
                  <div className="text-slate-600">Route: {bus.routeId}</div>
                  <div className="text-slate-500">
                    Updated: {loc.updatedAt ? new Date(loc.updatedAt).toLocaleTimeString() : 'N/A'}
                  </div>
                  {stale ? <div className="font-medium text-amber-700">Stale location</div> : null}
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MapContainer>

      {routeShapes.length > 0 && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] max-w-[260px] rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-panel">
          <div className="mb-1 font-semibold text-slate-700">Routes on map</div>
          <ul className="space-y-1">
            {routeShapes.map((shape) => (
              <li key={`legend-${shape.routeId}`} className="flex items-center gap-2">
                <span className="inline-block h-1 w-4 rounded" style={{ backgroundColor: shape.color, opacity: shape.routeId === activeRouteId ? 1 : 0.6 }}></span>
                <span className={shape.routeId === activeRouteId ? 'font-semibold text-slate-900' : 'text-slate-600'}>
                  {shape.routeId} · {shape.routeName}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
