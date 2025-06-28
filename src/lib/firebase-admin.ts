
import admin from 'firebase-admin';

// This function ensures the Firebase Admin app is initialized only once.
const initializeAdminApp = () => {
  // If the app is already initialized, return the existing instance.
  if (admin.apps.length > 0) {
    return admin.app();
  }

  // Check if the service account key is in environment variables.
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    // This error is critical. It will stop the server process and provide a clear message.
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON environment variable not set. Please ensure it is present in your .env file.'
    );
  }

  try {
    const serviceAccount = JSON.parse(serviceAccountJson);

    // Initialize the app with the service account credentials.
    console.log("Initializing Firebase Admin SDK...");
    return admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  } catch (error: any) {
    // This will catch errors if the JSON is malformed.
    console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', error);
    throw new Error(
      'Firebase Admin initialization failed due to invalid service account credentials.'
    );
  }
};

// Initialize the app and export the services.
// This code runs once when the module is first imported.
const adminApp = initializeAdminApp();
export const adminDb = adminApp.firestore();
export const adminAuth = adminApp.auth();

    