import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  browserLocalPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type Auth,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

let auth: Auth;
try {
  auth = initializeAuth(app, {
    persistence: [browserLocalPersistence, inMemoryPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  auth = getAuth(app);
}

export { auth };

export const GOOGLE_SHEETS_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
];

const provider = new GoogleAuthProvider();
GOOGLE_SHEETS_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: "consent",
});

// Strict in-memory token cache (never stored in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthSignedOut?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // User has a Firebase session, though OAuth access token needs re-consent if page reloaded
        onAuthSuccess?.(user, null);
      }
    } else {
      cachedAccessToken = null;
      cachedTokenExpiresAt = 0;
      onAuthSignedOut?.();
    }
  });
};

export const googleSignInForSheets = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        "Google Sheets ആക്സസ് ടോക്കൺ ലഭിച്ചില്ല. ദയവായി വീണ്ടും Sign in with Google ചെയ്യുക."
      );
    }
    cachedAccessToken = credential.accessToken;
    // Standard Google OAuth access tokens live ~55 minutes safely in memory
    cachedTokenExpiresAt = Date.now() + 55 * 60 * 1000;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getSheetsAccessToken = (): string | null => {
  if (!cachedAccessToken) return null;
  if (Date.now() >= cachedTokenExpiresAt) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    return null;
  }
  return cachedAccessToken;
};

export const clearSheetsAccessToken = (): void => {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
};

export const googleLogout = async (): Promise<void> => {
  await auth.signOut();
  clearSheetsAccessToken();
};

export default app;
