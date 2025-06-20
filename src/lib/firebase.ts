import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// IMPORTANT: Replace with your actual Firebase configuration
// These should be stored in environment variables (e.g., .env.local)
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "your-api-key",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "your-auth-domain",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "your-project-id",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "your-storage-bucket",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "your-messaging-sender-id",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "your-app-id",
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);

// If running in development, connect to emulators
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  // Check if emulators are already running - this is a common pattern
  // but be careful with multiple initializations if not handled correctly.
  // For simplicity, we assume they are started elsewhere or this is the first connection.
  try {
    // Note: Check window object to ensure this runs only on client for emulators
    // connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
    // connectFirestoreEmulator(db, "localhost", 8080);
    // console.log("Connected to Firebase Emulators");
  } catch (error) {
    // console.error("Error connecting to Firebase Emulators:", error);
    // It's possible emulators are not running or already connected.
  }
}


export { app, auth, db };
