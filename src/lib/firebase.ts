
import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, enableIndexedDbPersistence } from 'firebase/firestore';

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
// NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="your-measurement-id" // Optional

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyACgZuP26CLo8pvbJ-ALAeitbHPhOqB7pc",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "km-company-00786.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "km-company-00786",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "km-company-00786.appspot.com",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "754560352450",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:754560352450:web:b95d029ce799cbc2bfbb5b",
  // measurementId is optional and will be used if NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID is set
  ...(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID && { measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID }),
};

// Initialize Firebase
let app;
if (!getApps().length) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const auth = getAuth(app);
const db = getFirestore(app);

// Enable offline persistence only on the client-side
if (typeof window !== 'undefined') {
    const enablePersistence = async () => {
        try {
            await enableIndexedDbPersistence(db);
        } catch (err: any) {
            if (err.code == 'failed-precondition') {
                console.warn('Firestore offline persistence failed: multiple tabs open.');
            } else if (err.code == 'unimplemented') {
                console.warn('Firestore offline persistence is not supported in this browser.');
            }
        }
    };
    enablePersistence();
}


// If running in development, connect to emulators (optional)
// Ensure emulators are started (e.g., firebase emulators:start)
// The emulator connections are commented out by default. Uncomment if you are using Firebase Emulators.
// if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  // Check if Firebase SDK is already connected to emulators to avoid multiple connections
  // This simple check might not be foolproof in all scenarios but covers common cases.
  // @ts-ignore // auth.emulatorConfig is not publicly typed but can be checked
  // if (!auth.emulatorConfig) {
    // try {
    //   connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
    //   console.log("Auth Emulator connected");
    // } catch (error) {
    //   console.warn("Could not connect to Auth Emulator. Ensure it's running. Error:", error);
    // }
  // }
  // @ts-ignore // db.emulatorConfig is not publicly typed
  // if (!db.emulatorConfig) {
    // try {
    //   connectFirestoreEmulator(db, "localhost", 8080);
    //   console.log("Firestore Emulator connected");
    // } catch (error) {
    //   console.warn("Could not connect to Firestore Emulator. Ensure it's running. Error:", error);
    // }
  // }
// }

export { app, auth, db };
