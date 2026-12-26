import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase, onValue, ref } from 'firebase/database'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export function firebaseClientConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.databaseURL &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  )
}

function ensureApp() {
  if (!firebaseClientConfigured()) throw new Error('Firebase client configuration is missing.')
  return getApps().length ? getApp() : initializeApp(firebaseConfig)
}

// Local Firebase Emulator Suite only. Set VITE_FIREBASE_USE_EMULATOR=true to
// test the Firebase Auth + Realtime Database path without a cloud project.
const useEmulators = import.meta.env.VITE_FIREBASE_USE_EMULATOR === 'true'
const authEmulatorUrl = `http://${import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099'}`
const [databaseEmulatorHost, databaseEmulatorPort] = (
  import.meta.env.VITE_FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000'
).split(':')
let authEmulatorAttached = false
let databaseEmulatorAttached = false

function ensureAuth() {
  const auth = getAuth(ensureApp())
  if (useEmulators && !authEmulatorAttached) {
    connectAuthEmulator(auth, authEmulatorUrl, { disableWarnings: true })
    authEmulatorAttached = true
  }
  return auth
}

function ensureDatabase() {
  const database = getDatabase(ensureApp())
  if (useEmulators && !databaseEmulatorAttached) {
    connectDatabaseEmulator(database, databaseEmulatorHost, Number(databaseEmulatorPort))
    databaseEmulatorAttached = true
  }
  return database
}

export async function signInWithEmail(email, password) {
  return signInWithEmailAndPassword(ensureAuth(), email, password)
}

export async function registerWithEmail(email, password, name) {
  const credential = await createUserWithEmailAndPassword(ensureAuth(), email, password)
  if (name) await updateProfile(credential.user, { displayName: name })
  return credential
}

export async function signOutFirebase() {
  if (!firebaseClientConfigured()) return
  await signOut(ensureAuth())
}

export function watchFirebaseAuth(callback) {
  if (!firebaseClientConfigured()) return () => {}
  return onAuthStateChanged(ensureAuth(), callback)
}

export function watchRealtimeLocations(onLocations, onError) {
  if (!firebaseClientConfigured()) return () => {}
  const locationsRef = ref(ensureDatabase(), 'busLocations')
  return onValue(
    locationsRef,
    (snapshot) => onLocations(snapshot.val() || {}),
    (error) => onError?.(error),
  )
}
