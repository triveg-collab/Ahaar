import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-390b5798-2fdb-4f67-8017-c88b4866c3b1';
export const FIREBASE_API_KEY = firebaseConfig.apiKey;
export const FIRESTORE_REST_BASE_URL = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents`;

function initFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      FIRESTORE_DATABASE_ID,
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          experimentalAutoDetectLongPolling: true,
        },
        FIRESTORE_DATABASE_ID,
      );
    } catch {
      return getFirestore(app, FIRESTORE_DATABASE_ID);
    }
  }
}

export const db = initFirestoreClient();
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

// Separate provider for admin-initiated Google Sheets, Drive & Gmail OTP connection (minimum scopes only)
export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

const googleWorkspaceProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  googleWorkspaceProvider.addScope(scope);
}
googleWorkspaceProvider.setCustomParameters({
  prompt: 'select_account consent',
});

// Strictly in-memory OAuth access token cache (never stored in localStorage or sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceEmail: string | null = null;

onAuthStateChanged(auth, (user) => {
  if (!user || (cachedWorkspaceEmail && user.email?.toLowerCase() !== cachedWorkspaceEmail.toLowerCase())) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceEmail = null;
  }
});

// Ensure persistence never breaks in strict iframe environments
setPersistence(auth, browserLocalPersistence).catch(() =>
  setPersistence(auth, browserSessionPersistence).catch(() =>
    setPersistence(auth, inMemoryPersistence),
  ),
);

export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and click Continue with Google again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'The Google sign-in window was closed before completing sign-in. Click Continue with Google to try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not yet authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Google sign-in popup is restricted inside this embedded frame. Open the app in a new browser tab or allow third-party storage/popups.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Google Sign-In. Check your connection and retry.';
  }
  return msg || 'Google sign-in could not be completed. Please try again.';
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const result = await signInWithPopup(auth, googleWorkspaceProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Google did not return a spreadsheet access token. Please allow Google Sheets and Google Drive permissions in the popup.',
    );
  }
  cachedWorkspaceAccessToken = credential.accessToken;
  cachedWorkspaceEmail = result.user.email || null;
  return { user: result.user, accessToken: cachedWorkspaceAccessToken };
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceEmail = null;
}

export const logOut = async () => {
  clearWorkspaceAccessToken();
  await signOut(auth);
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return 'Could not save right now. Please try again.';
  let detail = raw;
  let op = '';
  let path = '';
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
      op = parsed.operationType || '';
      path = parsed.path || '';
    }
  } catch {
    // plain error string
  }
  const lower = detail.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied') || lower.includes('permission_denied')) {
    if (path.startsWith('orders/')) {
      return 'Order could not be saved because Firestore security rules rejected the request. Please ensure your latest firestore.rules are published to database "ai-studio-390b5798-2fdb-4f67-8017-c88b4866c3b1", refresh your Google sign-in, and retry.';
    }
    if (path.includes('/addresses/')) {
      return 'Could not save this address due to a permission check. Please confirm your receiver name, 10-digit mobile number, flat number, and street address, and ensure you are signed in.';
    }
    return 'Permission denied by the store database. Please refresh your sign-in session and try again.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Store database appears temporarily unreachable. Please check your internet connection and retry.';
  }
  if (op === OperationType.CREATE && detail.includes('400')) {
    return 'Some order details could not be validated. Please review your address, mobile numbers, and selected items.';
  }
  return detail.length > 260 ? 'Unable to complete this request right now. Please try again.' : detail;
}

export function isFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return true;
  }
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes("backend didn't respond") ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('network-request-failed') ||
    msg.includes('unavailable')
  );
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      try {
        const probe = await fetch(
          `${FIRESTORE_REST_BASE_URL}/settings/delivery?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
        );
        if (probe.ok || probe.status === 404 || probe.status === 403) {
          console.warn(
            'Firestore streaming channel timed out; HTTPS REST connection is active.',
          );
          return;
        }
      } catch {
        // Fall through to configuration error if HTTPS REST is also unreachable
      }
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function safeParseJson<T = Record<string, unknown>>(
  res: Response,
): Promise<{ data: T | null; rawText: string; isJson: boolean }> {
  const rawText = await res.text().catch(() => '');
  if (!rawText) {
    return { data: null, rawText: '', isJson: false };
  }
  try {
    return { data: JSON.parse(rawText) as T, rawText, isJson: true };
  } catch {
    return { data: null, rawText, isJson: false };
  }
}
