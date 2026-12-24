import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMap } from 'react-leaflet'
import L from 'leaflet'

const iconCache = new Map()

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
  height = 520,
}) {
  const selectedLocation = selectedBusId ? locations[selectedBusId] : null
  const center = selectedLocation
    ? [selectedLocation.latitude, selectedLocation.longitude]
    : routeStops[0]
      ? [routeStops[0].latitude, routeStops[0].longitude]
      : [15.8, 78.05]

  const routeLine = useMemo(() => routeStops.map((stop) => [stop.latitude, stop.longitude]), [routeStops])

  const fitPoints = useMemo(() => {
    if (routeStops.length > 0) return routeStops.map((stop) => [stop.latitude, stop.longitude])
    const pts = buses
      .map((bus) => locations[bus.busId])
      .filter(Boolean)
      .map((loc) => [loc.latitude, loc.longitude])
    return pts.length ? pts : [center]
  }, [routeStops, buses, locations, center])

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-panel" style={{ height }}>
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={fitPoints} />

        {routeLine.length > 1 && (
          <Polyline positions={routeLine} pathOptions={{ color: '#2563eb', weight: 4, opacity: 0.75 }} />
        )}

        {routeStops.map((stop, idx) => (
          <CircleMarker
            key={stop.stopId}
            center={[stop.latitude, stop.longitude]}
            radius={idx === 0 || idx === routeStops.length - 1 ? 7 : 5}
            pathOptions={{ color: '#1e3a8a', fillColor: '#ffffff', fillOpacity: 1, weight: 2 }}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-semibold">{stop.name}</div>
                <div className="text-slate-600">{stop.stopId}</div>
                {stop.landmark ? <div className="text-slate-500">{stop.landmark}</div> : null}
              </div>
            </Popup>
          </CircleMarker>
        ))}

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
    </div>
  )
}
