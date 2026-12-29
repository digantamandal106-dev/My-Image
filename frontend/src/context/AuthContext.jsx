import { createContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isConfigured } from '../services/firebase';
import { ensureUserDocument } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(isConfigured && auth));
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);

  const loadUserProfile = useCallback(async (user) => {
    if (!user) {
      setUserProfile(null);
      setProfileError(null);
      setProfileLoading(false);
      return null;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      const profile = await ensureUserDocument(user);
      setUserProfile(profile);
      return profile;
    } catch (err) {
      setUserProfile(null);
      setProfileError(
        err?.message || 'Failed to load user profile from Firestore.'
      );
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    return loadUserProfile(currentUser);
  }, [currentUser, loadUserProfile]);

  useEffect(() => {
    if (!isConfigured || !auth) {
      setAuthLoading(false);
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
      await loadUserProfile(user);
    });

    return () => unsubscribe();
  }, [loadUserProfile]);

  const value = {
    currentUser,
    userProfile,
    authLoading,
    profileLoading,
    profileError,
    loading: authLoading || profileLoading,
    isAuthenticated: Boolean(currentUser),
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export { AuthContext };
