import { useMemo } from 'react'
import StatCard from '../components/StatCard'
import ServicesExplorer, { allServices as services, servicesSource } from '../components/ServicesExplorer'
import servicesData from '../data/services.json'

export default function ServicesPage() {
  const destinations = useMemo(
    () => Array.from(new Set(services.map((s) => s.destination))).sort((a, b) => a.localeCompare(b)),
    [],
  )
  const times = useMemo(() => services.map((s) => s.leavesAt24).filter(Boolean).sort(), [])
  const labelFor = (time24) => services.find((s) => s.leavesAt24 === time24)?.leavesAtLabel || ''

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
        <h2 className="text-lg font-semibold text-slate-900">{servicesData.title}</h2>
        <p className="mt-1 text-sm text-slate-600">
          Bus service numbers, destinations, and departure times. Source:{' '}
          <span className="font-medium text-slate-800">{servicesSource}</span>.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {services.length} services to {destinations.length} destinations. Departure times are shown in 12-hour clock format.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bus services" value={services.length} hint="From the service list" />
        <StatCard label="Destinations" value={destinations.length} hint="Stations served" />
        <StatCard label="First departure" value={times.length ? labelFor(times[0]) : 'N/A'} hint="Earliest service" />
        <StatCard label="Last departure" value={times.length ? labelFor(times[times.length - 1]) : 'N/A'} hint="Latest service" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-panel">
        <ServicesExplorer idPrefix="service" />
      </div>
    </div>
  )
}
