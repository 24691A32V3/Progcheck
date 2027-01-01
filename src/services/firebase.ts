import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyAjyC_jeZvBqu2ac1E6Z5qJ5kPk-qJMWNs',
  authDomain: 'daily-reminders-be97a.firebaseapp.com',
  projectId: 'daily-reminders-be97a',
  storageBucket: 'daily-reminders-be97a.firebasestorage.app',
  messagingSenderId: '1035774351418',
  appId: '1:1035774351418:web:820d20baf7718031847d03',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Resolve React Native AsyncStorage persistence at runtime (Metro uses RN bundle)
type RNAuthModule = typeof FirebaseAuth & {
  getReactNativePersistence?: (
    storage: typeof AsyncStorage
  ) => FirebaseAuth.Persistence;
};

function createAuth(): FirebaseAuth.Auth {
  const rnAuth = FirebaseAuth as RNAuthModule;
  try {
    if (typeof rnAuth.getReactNativePersistence === 'function') {
      return FirebaseAuth.initializeAuth(app, {
        persistence: rnAuth.getReactNativePersistence(AsyncStorage),
      });
    }
    return FirebaseAuth.getAuth(app);
  } catch {
    // Already initialized (e.g., fast refresh during development)
    return FirebaseAuth.getAuth(app);
  }
}

export const auth = createAuth();
export const db = getFirestore(app);

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<FirebaseAuth.User> {
  const cred = await FirebaseAuth.createUserWithEmailAndPassword(
    auth,
    email,
    password
  );
  return cred.user;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<FirebaseAuth.User> {
  const cred = await FirebaseAuth.signInWithEmailAndPassword(
    auth,
    email,
    password
  );
  return cred.user;
}

export async function sendResetPassword(email: string): Promise<void> {
  await FirebaseAuth.sendPasswordResetEmail(auth, email);
}

export async function signOutUser(): Promise<void> {
  await FirebaseAuth.signOut(auth);
}

export function subscribeToAuthState(
  callback: (user: FirebaseAuth.User | null) => void
): () => void {
  return FirebaseAuth.onAuthStateChanged(auth, callback);
}

export function friendlyAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'That email address does not look valid.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try Log In instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'No internet connection. Please connect and try again.';
    default:
      return 'Something went wrong. Please check your internet and try again.';
  }
}
