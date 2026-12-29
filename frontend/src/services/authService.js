import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  isConfigured,
} from './firebase';

let pendingGoogleSignIn = null;
const pendingProfileEnsures = new Map();

function assertFirebaseReady() {
  if (!isConfigured || !auth || !db) {
    throw new Error(
      'Firebase is not configured. Copy frontend/.env.example to frontend/.env and add your Firebase Web App credentials.'
    );
  }
}

function logAuthError(context, error) {
  if (import.meta.env.DEV) {
    console.error(`[Auth Error: ${context}]`, {
      code: error?.code || null,
      message: error?.message || null,
      customData: error?.customData || null,
      stack: error?.stack || null,
    });
  }
}

export function mapAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and a number.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for OAuth sign-in in Firebase Console.';
    case 'auth/network-request-failed':
      return 'Network error occurred. Check your internet connection and try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this Firebase project.';
    default:
      return error?.message || 'An unexpected authentication error occurred.';
  }
}

function createAuthError(context, error) {
  logAuthError(context, error);
  const mapped = new Error(mapAuthError(error));
  mapped.code = error?.code || null;
  mapped.customData = error?.customData || null;
  return mapped;
}

/**
 * Idempotently ensures a Firestore user document exists at users/{uid}.
 * Deduplicates concurrent calls for the same UID and never trusts role/plan/status from client inputs.
 */
export async function ensureUserDocument(user, fallbackDisplayName = null) {
  assertFirebaseReady();
  if (!user?.uid) {
    throw new Error('Authenticated user with UID is required.');
  }

  if (pendingProfileEnsures.has(user.uid)) {
    return pendingProfileEnsures.get(user.uid);
  }

  const promise = (async () => {
    try {
      const userRef = doc(db, 'users', user.uid);

      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(userRef);

        if (!snapshot.exists()) {
          transaction.set(userRef, {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || fallbackDisplayName || null,
            photoURL: user.photoURL || null,
            plan: 'free',
            role: 'user',
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existing = snapshot.data();
          const nextEmail = existing.email || user.email || '';
          const nextDisplayName =
            existing.displayName || user.displayName || fallbackDisplayName || null;
          const nextPhotoURL = existing.photoURL || user.photoURL || null;

          // Avoid unnecessary Firestore writes when profile fields are already in sync
          const hasChanges =
            nextEmail !== (existing.email || '') ||
            nextDisplayName !== (existing.displayName ?? null) ||
            nextPhotoURL !== (existing.photoURL ?? null);

          if (hasChanges) {
            transaction.update(userRef, {
              email: nextEmail,
              displayName: nextDisplayName,
              photoURL: nextPhotoURL,
              updatedAt: serverTimestamp(),
            });
          }
        }
      });

      const updatedSnap = await getDoc(userRef);
      if (!updatedSnap.exists()) {
        throw new Error('User profile document was not found in Firestore after creation.');
      }
      return updatedSnap.data();
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('[Firestore Profile Error]', {
          uid: user.uid,
          code: error?.code || null,
          message: error?.message || null,
        });
      }
      const profileErr = new Error(
        `Unable to load or create Firestore user profile: ${error?.message || 'Unknown error'}`
      );
      profileErr.code = error?.code || null;
      throw profileErr;
    }
  })();

  pendingProfileEnsures.set(user.uid, promise);
  try {
    return await promise;
  } finally {
    pendingProfileEnsures.delete(user.uid);
  }
}

export async function getUserProfile(uid) {
  assertFirebaseReady();
  if (!uid) return null;
  const userRef = doc(db, 'users', uid);
  const snapshot = await getDoc(userRef);
  return snapshot.exists() ? snapshot.data() : null;
}

export async function registerUser({ fullName, email, password }) {
  assertFirebaseReady();
  const trimmedName = fullName.trim();
  const trimmedEmail = email.trim();

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      trimmedEmail,
      password
    );

    if (trimmedName) {
      await updateProfile(credential.user, { displayName: trimmedName });
    }

    const profile = await ensureUserDocument(credential.user, trimmedName);
    return { user: credential.user, profile };
  } catch (error) {
    throw createAuthError('registerUser', error);
  }
}

export async function loginUser({ email, password }) {
  assertFirebaseReady();
  const trimmedEmail = email.trim();

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      trimmedEmail,
      password
    );
    const profile = await ensureUserDocument(credential.user);
    return { user: credential.user, profile };
  } catch (error) {
    throw createAuthError('loginUser', error);
  }
}

export function loginWithGoogle() {
  assertFirebaseReady();
  if (!googleProvider) {
    throw new Error('Google authentication provider is not initialized.');
  }

  if (pendingGoogleSignIn) {
    return pendingGoogleSignIn;
  }

  // Invoke signInWithPopup synchronously within the user click event (no prior await)
  pendingGoogleSignIn = signInWithPopup(auth, googleProvider)
    .then(async (credential) => {
      const profile = await ensureUserDocument(credential.user);
      return { user: credential.user, profile };
    })
    .catch((error) => {
      throw createAuthError('loginWithGoogle', error);
    })
    .finally(() => {
      pendingGoogleSignIn = null;
    });

  return pendingGoogleSignIn;
}

export async function logoutUser() {
  assertFirebaseReady();
  try {
    await signOut(auth);
  } catch (error) {
    throw createAuthError('logoutUser', error);
  }
}

export async function resetPassword(email) {
  assertFirebaseReady();
  const trimmedEmail = email.trim();
  try {
    await sendPasswordResetEmail(auth, trimmedEmail);
  } catch (error) {
    throw createAuthError('resetPassword', error);
  }
}
