import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { getDatabase, onValue, ref } from 'firebase/database'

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

function ensureAuth() {
  return getAuth(ensureApp())
}

function ensureDatabase() {
  return getDatabase(ensureApp())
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
