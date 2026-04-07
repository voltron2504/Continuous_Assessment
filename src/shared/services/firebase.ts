// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

const stripControlWhitespace = (value: string): string =>
  value
    .split('')
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

const getRequiredEnv = (key: string): string => {
  const value = import.meta.env[key as keyof ImportMetaEnv];
  const normalized = stripControlWhitespace(String(value || ''));
  if (!normalized) {
    throw new Error(`[Firebase] Missing required environment variable: ${key}`);
  }
  return normalized;
};

/**
 * Ensures the auth domain is non-empty, lowercased, and stripped of protocol/trailing slash.
 * REQUIRED: Must be set in deployment environment as VITE_FIREBASE_AUTH_DOMAIN (e.g. project.firebaseapp.com)
 */
const normalizeAuthDomain = (value: string): string => {
  if (!value || !value.trim()) {
    throw new Error('[Firebase] VITE_FIREBASE_AUTH_DOMAIN is required and must be non-empty.');
  }
  const trimmed = stripControlWhitespace(value).toLowerCase();
  // Accept both "project.firebaseapp.com" and accidental URL formats.
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
};

const normalizeProjectId = (value: string): string => {
  const trimmed = stripControlWhitespace(value).toLowerCase();
  const sanitized = trimmed.replace(/[^a-z0-9-]/g, '');
  if (!sanitized) {
    throw new Error('[Firebase] VITE_FIREBASE_PROJECT_ID is required and invalid after cleanup.');
  }
  return sanitized;
};

const normalizeStorageBucket = (value: string): string => {
  const trimmed = stripControlWhitespace(value).toLowerCase();
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
};

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: getRequiredEnv('VITE_FIREBASE_API_KEY'),
  authDomain: normalizeAuthDomain(getRequiredEnv('VITE_FIREBASE_AUTH_DOMAIN')),
  projectId: normalizeProjectId(getRequiredEnv('VITE_FIREBASE_PROJECT_ID')),
  storageBucket: normalizeStorageBucket(getRequiredEnv('VITE_FIREBASE_STORAGE_BUCKET')),
  messagingSenderId: getRequiredEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: getRequiredEnv('VITE_FIREBASE_APP_ID'),
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
let db;
let persistenceEnabled = true;

try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
    experimentalAutoDetectLongPolling: true,
    useFetchStreams: false,
  });
  if (import.meta.env.DEV) console.info('[Firestore] Persistent cache enabled (multi-tab).');
} catch (err) {
  persistenceEnabled = false;
  db = initializeFirestore(app, {
    localCache: memoryLocalCache(),
    experimentalAutoDetectLongPolling: true,
    useFetchStreams: false,
  });
  if (import.meta.env.DEV)
    console.warn('[Firestore] Persistent cache unavailable. Using memory cache.', err);
}

// Keep this export for compatibility with existing callers.
export const dbPersistenceReady = Promise.resolve(persistenceEnabled);

const auth = getAuth(app);
const functions = getFunctions(app);

export { app, db, auth, functions };
