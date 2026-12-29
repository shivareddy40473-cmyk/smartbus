import { useEffect, useMemo, useRef, useState } from 'react'
import PassengerDashboard from './pages/PassengerDashboard'
import DriverDashboard from './pages/DriverDashboard'
import AdminDashboard from './pages/AdminDashboard'
import TimetablePage from './pages/TimetablePage'
import ServicesPage from './pages/ServicesPage'
import { ADMIN, PASSENGER, DRIVERS } from './data/sampleData'
import { useDemoData } from './hooks/useDemoData'
import {
  appMode,
  fetchMe,
  loginDemo,
  refreshData,
  registerProfile,
  resetDemo,
  setApiAuth,
  usingBackend,
} from './services/api'
import {
  registerWithEmail,
  signInWithEmail,
  signOutFirebase,
  watchFirebaseAuth,
  watchRealtimeLocations,
} from './services/firebase'
import { replaceRemoteData } from './services/demoStore'

const ROLE_OPTIONS = [
  { value: 'passenger', label: 'Passenger' },
  { value: 'driver', label: 'Driver' },
  { value: 'admin', label: 'Administrator' },
]

const MODE_LABELS = {
  'local-demo': 'Local demo: simulated data',
  'backend-demo': 'Backend demo: simulated data',
  firebase: 'Live: Firebase + API',
  unconfigured: 'Setup needed',
}

function defaultUserForRole(role, driverId) {
  if (role === 'admin') return ADMIN
  if (role === 'driver') return DRIVERS.find((driver) => driver.userId === driverId) || DRIVERS[0]
  return PASSENGER
}

function authErrorMessage(error) {
  const code = error?.code || ''
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email or password is incorrect.'
  }
  if (code === 'auth/email-already-in-use') return 'An account already uses this email.'
  if (code === 'auth/weak-password') return 'Password must have at least 6 characters.'
  if (code === 'auth/invalid-email') return 'Enter a valid email address.'
  if (code === 'auth/operation-not-allowed') return 'Email/password sign-in is not enabled in Firebase Authentication.'
  if (code === 'auth/network-request-failed') return 'Network error. Check your connection and try again.'
  return error?.message || 'Sign-in failed. Try again.'
}

export default function App() {
  const mode = useMemo(() => appMode(), [])
  const [role, setRole] = useState('passenger')
  const [driverId, setDriverId] = useState(DRIVERS[0]?.userId || '')
  const [user, setUser] = useState(null)
  const [activeTab, setActiveTab] = useState('passenger')
  const { state, tick } = useDemoData({ simulate: true, intervalMs: 5000 })

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [registering, setRegistering] = useState(false)
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authReady, setAuthReady] = useState(mode !== 'firebase')
  const authActionRef = useRef(false)

  const drivers = state.drivers?.length ? state.drivers : DRIVERS

  // Restore a Firebase session and load the trusted role/assignment from the API.
  useEffect(() => {
    if (mode !== 'firebase') {
      setAuthReady(true)
      return undefined
    }
    let cancelled = false
    const unsubscribe = watchFirebaseAuth(async (firebaseUser) => {
      if (cancelled || authActionRef.current) return
      if (!firebaseUser) {
        setApiAuth({})
        setUser(null)
        setAuthReady(true)
        return
      }
      try {
        const token = await firebaseUser.getIdToken()
        if (cancelled) return
        setApiAuth({ token, userId: firebaseUser.uid })
        const profile = await fetchMe()
        if (cancelled) return
        setApiAuth({ token, role: profile.role, userId: profile.userId })
        setUser(profile)
        setAuthError('')
      } catch (error) {
        if (cancelled) return
        setAuthError(error?.message || 'Could not load your profile.')
        setApiAuth({})
        setUser(null)
        await signOutFirebase().catch(() => {})
      } finally {
        if (!cancelled) setAuthReady(true)
      }
    })
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [mode])

  // Keep the dashboard tab aligned with the signed-in role.
  useEffect(() => {
    if (user?.role) setActiveTab(user.role)
  }, [user])

  // Load API data as soon as a backend session is available.
  useEffect(() => {
    if (user && usingBackend()) refreshData()
  }, [user])

  // In Firebase mode, listen to Realtime Database for live location updates.
  useEffect(() => {
    if (mode !== 'firebase' || !user) return undefined
    return watchRealtimeLocations(
      (locations) => replaceRemoteData({ locations }),
      (error) => console.warn('Live location subscription failed:', error?.message || error),
    )
  }, [mode, user])

  async function handleFirebaseSubmit(e) {
    e.preventDefault()
    setAuthError('')
    if (!email.trim() || !password) {
      setAuthError('Enter your email and password.')
      return
    }
    if (registering && name.trim().length < 2) {
      setAuthError('Enter your name (at least 2 characters).')
      return
    }

    setBusy(true)
    authActionRef.current = true
    try {
      const credential = registering
        ? await registerWithEmail(email.trim(), password, name.trim())
        : await signInWithEmail(email.trim(), password)
      const token = await credential.user.getIdToken()
      setApiAuth({ token, userId: credential.user.uid })

      if (registering) {
        await registerProfile(name.trim())
      }

      const profile = await fetchMe()
      setApiAuth({ token, role: profile.role, userId: profile.userId })
      setUser(profile)
      setPassword('')
      refreshData()
    } catch (error) {
      setAuthError(authErrorMessage(error))
      if (registering) {
        // Do not leave a half-created Firebase session after a failed registration.
        await signOutFirebase().catch(() => {})
        setApiAuth({})
      }
    } finally {
      authActionRef.current = false
      setBusy(false)
    }
  }

  async function handleDemoLogin(e) {
    e.preventDefault()
    setAuthError('')
    if (mode === 'backend-demo') {
      setBusy(true)
      try {
        const demoName = role === 'admin' ? 'Admin User' : role === 'driver' ? undefined : 'Passenger'
        const next = await loginDemo(role, role === 'driver' ? driverId : role === 'admin' ? 'ADM001' : 'USR001', demoName)
        setUser(next)
        refreshData()
      } catch (error) {
        setAuthError(error?.message || 'Demo sign-in failed.')
      } finally {
        setBusy(false)
      }
      return
    }
    setUser(defaultUserForRole(role, driverId))
  }

  async function handleLogout() {
    if (mode === 'firebase') await signOutFirebase().catch(() => {})
    setApiAuth({})
    setUser(null)
    setActiveTab('passenger')
    setAuthError('')
  }

  function handleResetDemo() {
    resetDemo()
    window.location.reload()
  }

  const headerUserLabel = useMemo(() => {
    if (!user) return 'Not signed in'
    if (user.role === 'driver') {
      const liveDriver = state.drivers?.find((driver) => driver.userId === user.userId)
      const busId = mode === 'local-demo'
        ? liveDriver?.assignedBusId ?? user.assignedBusId
        : user.assignedBusId ?? liveDriver?.assignedBusId
      return `${user.name} (${busId || 'no bus assigned'})`
    }
    return `${user.name} (${user.role})`
  }, [user, state.drivers, mode])

  const isDemo = mode === 'local-demo' || mode === 'backend-demo'

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <span className="text-lg font-bold">SB</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-slate-900">SmartBus</h1>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Live Bus Tracking
                </span>
              </div>
              <p className="text-sm text-slate-500">Passenger visibility, driver-controlled sharing, admin management</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                mode === 'firebase'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : mode === 'unconfigured'
                    ? 'bg-rose-50 text-rose-700 ring-rose-200'
                    : 'bg-blue-50 text-blue-700 ring-blue-200'
              }`}
            >
              {MODE_LABELS[mode]}
            </span>
            <span className="text-sm text-slate-600">{headerUserLabel}</span>
            {user ? (
              <button
                onClick={handleLogout}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                Sign out
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!user ? (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-brand-700">Welcome</p>
                <h2 className="mt-2 text-2xl font-semibold text-slate-900">Track buses with clarity and consent</h2>
                <p className="mt-3 text-slate-600">
                  SmartBus shows the latest reported bus location on a map. Drivers choose when to share GPS, and
                  administrators manage routes, buses, and assignments.
                </p>
                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <div className="text-sm font-medium text-slate-900">Passengers</div>
                    <div className="mt-1 text-sm text-slate-600">Search buses, view route and latest location.</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <div className="text-sm font-medium text-slate-900">Drivers</div>
                    <div className="mt-1 text-sm text-slate-600">Start/stop sharing with explicit control.</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
                    <div className="text-sm font-medium text-slate-900">Admins</div>
                    <div className="mt-1 text-sm text-slate-600">Maintain buses, routes, stops, assignments.</div>
                  </div>
                </div>
                <p className="mt-6 text-xs text-slate-500">
                  {mode === 'firebase'
                    ? 'Live mode verifies Firebase sign-in on the API. Only the driver assigned to a bus can send its location.'
                    : 'Demo locations are simulated. Use demo sign-in below to explore the app without a Firebase project.'}
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
              {mode === 'unconfigured' ? (
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Backend configuration needed</h2>
                  <p className="mt-2 text-sm text-slate-600">
                    An API URL is set, but the frontend has no sign-in method. Add the <code>VITE_FIREBASE_*</code>{' '}
                    values for Firebase mode, or set <code>VITE_DEMO_AUTH=true</code> only for a local demo backend.
                  </p>
                </div>
              ) : mode === 'firebase' ? (
                <>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {registering ? 'Create passenger account' : 'Sign in'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {registering
                      ? 'New accounts are passengers. Administrators create driver accounts.'
                      : 'Use your SmartBus email and password.'}
                  </p>
                  {!authReady ? (
                    <p className="mt-5 text-sm text-slate-500">Checking your session...</p>
                  ) : (
                    <form className="mt-5 space-y-4" onSubmit={handleFirebaseSubmit}>
                      {registering ? (
                        <div>
                          <label htmlFor="signup-name" className="block text-sm font-medium text-slate-700">Name</label>
                          <input
                            id="signup-name"
                            type="text"
                            autoComplete="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                            placeholder="Your name"
                          />
                        </div>
                      ) : null}
                      <div>
                        <label htmlFor="signin-email" className="block text-sm font-medium text-slate-700">Email</label>
                        <input
                          id="signin-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                          placeholder="you@example.com"
                        />
                      </div>
                      <div>
                        <label htmlFor="signin-password" className="block text-sm font-medium text-slate-700">Password</label>
                        <input
                          id="signin-password"
                          type="password"
                          autoComplete={registering ? 'new-password' : 'current-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                          placeholder={registering ? 'At least 6 characters' : 'Your password'}
                        />
                      </div>
                      {authError ? (
                        <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200" role="alert">
                          {authError}
                        </div>
                      ) : null}
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                      >
                        {busy ? 'Please wait...' : registering ? 'Create account' : 'Sign in'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRegistering((value) => !value)
                          setAuthError('')
                        }}
                        className="text-sm text-brand-700 underline hover:text-brand-900"
                      >
                        {registering ? 'Already have an account? Sign in' : 'New passenger? Create an account'}
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <>
                  <h2 className="text-lg font-semibold text-slate-900">Sign in (demo)</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Choose a role to explore the {mode === 'backend-demo' ? 'backend demo' : 'local demo'}.
                  </p>
                  <form className="mt-5 space-y-4" onSubmit={handleDemoLogin}>
                    <div>
                      <label htmlFor="demo-role" className="block text-sm font-medium text-slate-700">Role</label>
                      <select
                        id="demo-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                      >
                        {ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>

                    {role === 'driver' && (
                      <div>
                        <label htmlFor="demo-driver" className="block text-sm font-medium text-slate-700">Driver account</label>
                        <select
                          id="demo-driver"
                          value={driverId}
                          onChange={(e) => setDriverId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                        >
                          {drivers.map((driver) => (
                            <option key={driver.userId} value={driver.userId}>
                              {driver.name} {driver.assignedBusId ? `(assigned: ${driver.assignedBusId})` : '(no assignment)'}
                            </option>
                          ))}
                        </select>
                        <p className="mt-1 text-xs text-slate-500">Location updates are restricted to the assigned bus.</p>
                      </div>
                    )}

                    {role === 'passenger' && (
                      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600 ring-1 ring-slate-200">
                        Signing in as <span className="font-medium text-slate-800">Passenger</span>. No password is needed in demo mode.
                      </div>
                    )}
                    {role === 'admin' && (
                      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600 ring-1 ring-slate-200">
                        Signing in as <span className="font-medium text-slate-800">Administrator</span>. Demo access for managing sample data.
                      </div>
                    )}

                    {authError ? (
                      <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200" role="alert">
                        {authError}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {busy ? 'Signing in...' : 'Continue'}
                    </button>
                  </form>

                  {mode === 'local-demo' ? (
                    <div className="mt-6 border-t border-slate-200 pt-4">
                      <button
                        type="button"
                        onClick={handleResetDemo}
                        className="text-sm text-slate-500 underline hover:text-slate-700"
                      >
                        Reset demo data
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {['passenger', 'driver', 'admin', 'timetable', 'services'].map((tab) => {
                  const publicTab = tab === 'timetable' || tab === 'services'
                  const allowed = publicTab || (user.role === 'admin' ? true : tab === user.role)
                  const active = activeTab === tab
                  return (
                    <button
                      key={tab}
                      onClick={() => allowed && setActiveTab(tab)}
                      disabled={!allowed}
                      aria-pressed={active}
                      className={`rounded-lg px-3 py-2 text-sm font-medium capitalize transition ${
                        active
                          ? 'bg-brand-600 text-white shadow-sm'
                          : allowed
                            ? 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
                            : 'cursor-not-allowed bg-slate-100 text-slate-400 ring-1 ring-slate-200'
                      }`}
                      title={allowed ? '' : 'Sign in with this role to access'}
                    >
                      {tab}
                    </button>
                  )
                })}
              </div>
              <div className="text-xs text-slate-500">
                Auto-refresh active{tick ? ` · ${new Date().toLocaleTimeString()}` : ''} (every 5s)
              </div>
            </div>

            {activeTab === 'passenger' && <PassengerDashboard state={state} />}
            {activeTab === 'driver' && <DriverDashboard user={user} state={state} mode={mode} />}
            {activeTab === 'admin' && <AdminDashboard state={state} mode={mode} />}
            {activeTab === 'timetable' && <TimetablePage />}
            {activeTab === 'services' && <ServicesPage />}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            SmartBus · Map data © OpenStreetMap contributors.{' '}
            {isDemo ? 'Locations are simulated unless browser GPS is active.' : 'Only assigned drivers can send live locations.'}
          </p>
          <p>Built with React, Tailwind, Leaflet, Express, and Firebase.</p>
        </div>
      </footer>
    </div>
  )
}
