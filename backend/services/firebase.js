import admin from 'firebase-admin'
import { existsSync, readFileSync } from 'node:fs'

let initialized = false
let initError = null

function serviceAccountFromEnv() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (rawJson) {
    const parsed = JSON.parse(rawJson)
    if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, '\n')
    return parsed
  }

  const accountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (accountPath && existsSync(accountPath)) {
    const parsed = JSON.parse(readFileSync(accountPath, 'utf8'))
    if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, '\n')
    return parsed
  }

  return null
}

export function firebaseEmulatorsEnabled() {
  return Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIREBASE_DATABASE_EMULATOR_HOST)
}

export function firebaseEnabled() {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_DATABASE_URL &&
      (firebaseEmulatorsEnabled() ||
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS),
  )
}

export function initFirebase() {
  if (initialized) return admin.apps.length ? admin.app() : null
  initialized = true
  if (!firebaseEnabled()) return null

  try {
    const serviceAccount = serviceAccountFromEnv()
    const emulators = firebaseEmulatorsEnabled()
    if (!serviceAccount && !emulators) {
      throw new Error('Firebase service account credentials are missing or unreadable.')
    }
    if (serviceAccount?.project_id && process.env.FIREBASE_PROJECT_ID !== serviceAccount.project_id) {
      throw new Error('FIREBASE_PROJECT_ID does not match the service account project_id.')
    }
    const options = {
      databaseURL: process.env.FIREBASE_DATABASE_URL,
      projectId: process.env.FIREBASE_PROJECT_ID,
    }
    // When an emulator host is set, the Admin SDK talks to the local emulator
    // and needs no real service account.
    if (serviceAccount) options.credential = admin.credential.cert(serviceAccount)
    return admin.initializeApp(options)
  } catch (error) {
    initError = error
    throw error
  }
}

export function firebaseInitError() {
  return initError
}

export function getFirebaseDb() {
  const app = initFirebase()
  if (!app) throw new Error('Firebase is not configured.')
  return admin.database(app)
}

export function getFirebaseAuth() {
  const app = initFirebase()
  if (!app) throw new Error('Firebase is not configured.')
  return admin.auth(app)
}

export async function verifyFirebaseIdToken(token) {
  return getFirebaseAuth().verifyIdToken(token, true)
}
