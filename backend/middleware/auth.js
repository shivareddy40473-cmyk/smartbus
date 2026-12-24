import { firebaseEnabled, verifyFirebaseIdToken } from '../services/firebase.js'
import { getDriver, getUser } from '../services/repository.js'

/**
 * Resolves the caller identity for protected API routes.
 *
 * Local demo: set DEMO_AUTH=true and send x-demo-role / x-demo-user-id.
 * The server refuses this mode when NODE_ENV=production.
 *
 * Firebase mode: send Authorization: Bearer <Firebase ID token>. The token is
 * verified with Firebase Admin, and the role/assignment come from trusted
 * Realtime Database records, not from request headers.
 */
export async function requireAuth(req, res, next) {
  try {
    if (process.env.DEMO_AUTH === 'true') {
      const role = String(req.header('x-demo-role') || '').toLowerCase()
      if (!['passenger', 'driver', 'admin'].includes(role)) {
        return res.status(401).json({ error: 'Authentication required (missing or invalid x-demo-role).' })
      }
      const userId = String(req.header('x-demo-user-id') || '') || null
      req.user = { userId, role }
      return next()
    }

    const match = String(req.header('authorization') || '').match(/^Bearer\s+(.+)$/i)
    if (!match) return res.status(401).json({ error: 'Authentication required (send a Firebase ID token).' })
    if (!firebaseEnabled()) {
      return res.status(503).json({ error: 'Authentication service is not configured on this server.' })
    }

    let decoded
    try {
      decoded = await verifyFirebaseIdToken(match[1])
    } catch (error) {
      const expired = ['auth/id-token-expired', 'auth/user-disabled', 'auth/user-not-found'].includes(error?.code)
      return res.status(401).json({ error: expired ? 'Session is no longer valid. Sign in again.' : 'Invalid authentication token.' })
    }

    const profile = (await getUser(decoded.uid)) || {}
    const driver = profile.role === 'driver' ? await getDriver(decoded.uid) : null
    const role = ['passenger', 'driver', 'admin'].includes(profile.role)
      ? profile.role
      : ['passenger', 'driver', 'admin'].includes(decoded.role)
        ? decoded.role
        : 'passenger'

    req.user = {
      userId: decoded.uid,
      name: profile.name || driver?.name || decoded.name || decoded.email || 'User',
      email: profile.email || decoded.email || '',
      role,
      assignedBusId: role === 'driver' ? driver?.assignedBusId || profile.assignedBusId || null : null,
    }
    return next()
  } catch (error) {
    console.error('Authentication check failed:', error?.message || error)
    return res.status(503).json({ error: 'Authentication service is temporarily unavailable.' })
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' })
    }
    return next()
  }
}
