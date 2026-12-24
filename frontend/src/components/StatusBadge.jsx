const styles = {
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  stale: 'bg-amber-50 text-amber-800 ring-amber-200',
  unknown: 'bg-slate-100 text-slate-700 ring-slate-200',
  inactive: 'bg-rose-50 text-rose-700 ring-rose-200',
}

export default function StatusBadge({ level = 'unknown', label }) {
  const cls = styles[level] || styles.unknown
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${level === 'live' ? 'bg-emerald-500' : level === 'stale' ? 'bg-amber-500' : level === 'inactive' ? 'bg-rose-500' : 'bg-slate-400'}`} />
      {label}
    </span>
  )
}
