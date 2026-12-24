import { useEffect, useState } from 'react'
import { subscribe, getState } from '../services/demoStore'
import { refreshData, refreshData as refresh } from '../services/api'

/**
 * Subscribes to store changes and drives periodic updates.
 * Demo mode: advances local simulation. Backend mode: syncs from the API.
 */
export function useDemoData({ simulate = true, intervalMs = 5000 } = {}) {
  const [state, setState] = useState(() => getState())
  const [tick, setTick] = useState(0)

  useEffect(() => subscribe(setState), [])

  useEffect(() => {
    if (!simulate) return undefined
    const id = setInterval(() => {
      refreshData()
      setTick((t) => t + 1)
    }, intervalMs)
    return () => clearInterval(id)
  }, [simulate, intervalMs])

  return { state, tick }
}
