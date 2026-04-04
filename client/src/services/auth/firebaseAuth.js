import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
};

function isPlaceholderValue(value) {
  return typeof value === 'string' && value.startsWith('your_');
}

function assertFirebaseConfig() {
  const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
  const missing = required.filter((key) => !firebaseConfig[key]);

  if (missing.length > 0) {
    const error = new Error(`Firebase config missing: ${missing.join(', ')}`);
    error.code = 'firebase/config-missing';
    throw error;
  }

  const placeholders = required.filter((key) => isPlaceholderValue(firebaseConfig[key]));
  if (placeholders.length > 0) {
    const error = new Error(`Firebase config placeholders found: ${placeholders.join(', ')}`);
    error.code = 'firebase/config-placeholder';
    throw error;
  }
}

function normalizeFirebasePopupError(error) {
  const message = String(error?.message || '').toUpperCase();
  const code = error?.code || '';

  if (message.includes('CONFIGURATION_NOT_FOUND') || code === 'auth/configuration-not-found') {
    const nextError = new Error(
      'Firebase project config was not found for this API key. Verify VITE_FIREBASE_* values and enable Authentication > Sign-in method > Google in Firebase console.'
    );
    nextError.code = 'firebase/configuration-not-found';
    throw nextError;
  }

  throw error;
}

let firebaseApp = null;
let firebaseAuth = null;

function getFirebaseAuthInstance() {
  if (!firebaseAuth) {
    assertFirebaseConfig();
    firebaseApp = initializeApp(firebaseConfig);
    firebaseAuth = getAuth(firebaseApp);
  }

  return firebaseAuth;
}

export async function signInWithGooglePopup() {
  const auth = getFirebaseAuthInstance();
  const provider = new GoogleAuthProvider();

  provider.setCustomParameters({
    prompt: 'select_account'
  });

  try {
    const popupResult = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(popupResult);
    // For backend verification with google-auth-library, prefer Google's OIDC idToken.
    // Firebase user token is a different token shape and may fail audience checks.
    const googleIdToken = credential?.idToken || null;
    const firebaseIdToken = await popupResult.user.getIdToken();
    const idToken = googleIdToken || firebaseIdToken;

    return {
      idToken,
      googleIdToken,
      firebaseIdToken,
      accessToken: credential?.accessToken || null,
      providerId: popupResult.providerId,
      firebaseUid: popupResult.user.uid,
      email: popupResult.user.email,
      displayName: popupResult.user.displayName,
      photoURL: popupResult.user.photoURL
    };
  } catch (error) {
    normalizeFirebasePopupError(error);
  }
}

export async function logoutFirebaseSession() {
  if (!firebaseAuth) {
    return;
  }

  await signOut(firebaseAuth);
}