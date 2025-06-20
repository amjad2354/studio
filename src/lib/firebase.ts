
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// IMPORTANT: Firebase Configuration
// The credentials below are used if environment variables are not set.
// For production, it's recommended to use environment variables (e.g., .env.local).
// Create a .env.local file in the root of your project and add your Firebase config there:
// NEXT_PUBLIC_FIREBASE_API_KEY="your-api-key"
// NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-auth-domain"
// NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
// NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-storage-bucket"
// NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="your-messaging-sender-id"
// NEXT_PUBLIC_FIREBASE_APP_ID="your-app-id"
// NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="your-measurement-id"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyA1nzejL3EUPi8p1wVIwPCw5oZcgfBY_PY",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "our-store-ims.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "our-store-ims",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "our-store-ims.appspot.com", // Corrected from firebasestorage.app
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "934941667220",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:934941667220:web:d36a6e9535e181f23e6981",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-PWM4XD2HM1"
};

// Initialize Firebase
let app;
if (!getApps().length) {
  // Check if the API key is still a placeholder (in case env vars are not set and defaults are placeholders)
  if (firebaseConfig.apiKey === "REPLACE_WITH_YOUR_API_KEY" || firebaseConfig.apiKey === "AIzaSyA1nzejL3EUPi8p1wVIwPCw5oZcgfBY_PY" && process.env.NEXT_PUBLIC_FIREBASE_API_KEY === undefined) {
    // Only warn if the default key (the one just provided) is used AND no env var is set.
    // This avoids warning if the user *intends* to use this specific key.
    if (firebaseConfig.apiKey === "REPLACE_WITH_YOUR_API_KEY") {
        console.warn(
          "Firebase API Key is a placeholder. Please update your Firebase configuration in .env.local or directly in src/lib/firebase.ts."
        );
    }
  }
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const auth = getAuth(app);
const db = getFirestore(app);

// If running in development, connect to emulators (optional)
// Ensure emulators are started (e.g., firebase emulators:start)
// The emulator connections are commented out by default. Uncomment if you are using Firebase Emulators.
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  // Check if Firebase SDK is already connected to emulators to avoid multiple connections
  // This simple check might not be foolproof in all scenarios but covers common cases.
  // @ts-ignore // auth.emulatorConfig is not publicly typed but can be checked
  if (!auth.emulatorConfig) {
    // try {
    //   connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
    //   console.log("Auth Emulator connected");
    // } catch (error) {
    //   console.warn("Could not connect to Auth Emulator. Ensure it's running. Error:", error);
    // }
  }
  // @ts-ignore // db.emulatorConfig is not publicly typed
  if (!db.emulatorConfig) {
    // try {
    //   connectFirestoreEmulator(db, "localhost", 8080);
    //   console.log("Firestore Emulator connected");
    // } catch (error) {
    //   console.warn("Could not connect to Firestore Emulator. Ensure it's running. Error:", error);
    // }
  }
}

export { app, auth, db };
