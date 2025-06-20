
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// IMPORTANT: Firebase Configuration
// You MUST replace the placeholder values below with your actual Firebase project credentials.
// These credentials should be stored in environment variables (e.g., .env.local) for security.
// Create a .env.local file in the root of your project and add your Firebase config there:
// NEXT_PUBLIC_FIREBASE_API_KEY="your-api-key"
// NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-auth-domain"
// NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
// NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-storage-bucket"
// NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="your-messaging-sender-id"
// NEXT_PUBLIC_FIREBASE_APP_ID="your-app-id"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "REPLACE_WITH_YOUR_API_KEY",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "REPLACE_WITH_YOUR_AUTH_DOMAIN",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "REPLACE_WITH_YOUR_PROJECT_ID",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "REPLACE_WITH_YOUR_STORAGE_BUCKET",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "REPLACE_WITH_YOUR_MESSAGING_SENDER_ID",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "REPLACE_WITH_YOUR_APP_ID",
};

// Initialize Firebase
let app;
if (!getApps().length) {
  // Check if the API key is still a placeholder. If so, warn the user.
  if (firebaseConfig.apiKey === "REPLACE_WITH_YOUR_API_KEY") {
    console.warn(
      "Firebase API Key is a placeholder. Please update your Firebase configuration in .env.local (or directly in src/lib/firebase.ts if not using environment variables) with your actual project credentials to use Firebase services."
    );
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
