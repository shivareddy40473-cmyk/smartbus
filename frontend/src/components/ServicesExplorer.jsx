import { useMemo, useState } from 'react'
import servicesData from '../data/services.json'

const inputClass =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100'

export const allServices = servicesData.services || []
export const servicesSource = servicesData.source

export default function ServicesExplorer({ idPrefix = 'service' }) {
  const services = allServices
  const [query, setQuery] = useState('')
  const [destination, setDestination] = useState('all')
  const [type, setType] = useState('all')
  const [sortBy, setSortBy] = useState('time')

  const destinations = useMemo(
    () => Array.from(new Set(services.map((s) => s.destination))).sort((a, b) => a.localeCompare(b)),
    [services],
  )
  const types = useMemo(
    () => Array.from(new Set(services.map((s) => s.serviceType))).sort((a, b) => a.localeCompare(b)),
    [services],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = services.filter((service) => {
      if (destination !== 'all' && service.destination !== destination) return false
      if (type !== 'all' && service.serviceType !== type) return false
      if (!q) return true
      return (
        service.serviceNo.toLowerCase().includes(q) ||
        service.serviceType.toLowerCase().includes(q) ||
        service.destination.toLowerCase().includes(q) ||
        service.leavesAtLabel.toLowerCase().includes(q)
      )
    })
    const sorted = [...list]
    if (sortBy === 'time') sorted.sort((a, b) => a.leavesAt24.localeCompare(b.leavesAt24) || a.serviceNo.localeCompare(b.serviceNo))
    else if (sortBy === 'service') sorted.sort((a, b) => Number(a.serviceNo) - Number(b.serviceNo))
    else if (sortBy === 'destination') sorted.sort((a, b) => a.destination.localeCompare(b.destination) || a.leavesAt24.localeCompare(b.leavesAt24))
    return sorted
  }, [services, query, destination, type, sortBy])

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="md:col-span-2 xl:col-span-1">
          <label htmlFor={`${idPrefix}-search`} className="block text-sm font-medium text-slate-800">
            Search
          </label>
          <input
            id={`${idPrefix}-search`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Service no, type, or destination"
            className={`mt-1 w-full ${inputClass}`}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-destination`} className="block text-sm font-medium text-slate-800">
            Destination
          </label>
          <select
            id={`${idPrefix}-destination`}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className={`mt-1 w-full ${inputClass}`}
          >
            <option value="all">All destinations</option>
            {destinations.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-type`} className="block text-sm font-medium text-slate-800">
            Bus type
          </label>
          <select
            id={`${idPrefix}-type`}
            value={type}
            onChange={(e) => setType(e.target.value)}
            className={`mt-1 w-full ${inputClass}`}
          >
            <option value="all">All types</option>
            {types.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-sort`} className="block text-sm font-medium text-slate-800">
            Sort by
          </label>
          <select
            id={`${idPrefix}-sort`}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className={`mt-1 w-full ${inputClass}`}
          >
            <option value="time">Departure time</option>
            <option value="service">Service number</option>
            <option value="destination">Destination</option>
          </select>
        </div>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900">Departures</h3>
          <p className="text-xs text-slate-500">
            Showing {filtered.length} of {services.length} services
          </p>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-slate-200 bg-white text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Service no</th>
                <th className="px-3 py-2">Bus type</th>
                <th className="px-3 py-2">Destination</th>
                <th className="px-3 py-2">Departs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((service) => (
                <tr key={service.serviceNo} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{service.serviceNo}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{service.serviceType}</td>
                  <td className="px-3 py-2 text-slate-700">{service.destination}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{service.leavesAtLabel}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-center text-sm text-slate-500">
                    No services match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
