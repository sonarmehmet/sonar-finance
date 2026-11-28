import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, browserLocalPersistence, setPersistence } from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager, connectFirestoreEmulator,
} from 'firebase/firestore';

const useEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCIRF3u09IGVV2EgY11BHxMsWPt1gArcxY',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'sonar-finance.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'sonar-finance',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:279576356773:web:9d5f6ae4daec9a4da1aa4c',
};
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence);

// docs/05: yerel önbellek = Firestore kalıcı önbelleği (IndexedDB); ayrı SQLite yok.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentSingleTabManager(undefined) }),
});

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const isEmulator = useEmulator;

/** Gerçek Firebase anahtarı verilmedi mi? (demo değerleriyle giriş yapılamaz) */
export const firebaseConfigured = true;
