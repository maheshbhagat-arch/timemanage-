import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { ensureUserProfile, updateUserProfileRecord } from '../services/firestoreService';
import type { UserPreferences, UserProfile } from '../types';
import { useTheme } from './ThemeContext';

const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL || 'www.mahesh8448@gmail.com')
  .trim()
  .toLowerCase();

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  accessDeniedMessage: string | null;
  clearAccessDenied: () => void;
  ownerEmail: string;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  saveProfileName: (name: string) => Promise<void>;
  savePreferences: (prefs: UserPreferences) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isAuthorizedOwner(firebaseUser: User): boolean {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  return email === OWNER_EMAIL;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { theme, setThemeLocal } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        if (!isAuthorizedOwner(firebaseUser)) {
          const attempted = firebaseUser.email || 'This account';
          await signOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setAccessDeniedMessage(
            `Access denied for ${attempted}. This personal workspace is restricted strictly to the designated owner account.`
          );
          setAuthReady(true);
          return;
        }

        setAccessDeniedMessage(null);
        setUser(firebaseUser);
        try {
          const loaded = await ensureUserProfile(firebaseUser, undefined, theme);
          setProfile(loaded);
          setThemeLocal(loaded.preferences.theme);
        } catch (err) {
          console.error('Failed to load owner profile:', err);
          setProfile({
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Owner',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || undefined,
            preferences: { theme, dateFormat: 'MMM d, yyyy', timeFormat: '12h' },
            createdAt: null,
            updatedAt: null,
          });
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearAccessDenied = useCallback(() => setAccessDeniedMessage(null), []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAccessDeniedMessage(null);
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (!isAuthorizedOwner(cred.user)) {
      await signOut(auth).catch(() => {});
      throw new Error(
        `Access denied for ${cred.user.email || 'this account'}. Only the designated owner account may access this workspace.`
      );
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAccessDeniedMessage(null);
    const cred = await signInWithPopup(auth, googleProvider);
    if (!isAuthorizedOwner(cred.user)) {
      const attempted = cred.user.email || 'This account';
      await signOut(auth).catch(() => {});
      throw new Error(
        `Access denied for ${attempted}. Only the designated owner account may access this workspace.`
      );
    }
    const loaded = await ensureUserProfile(cred.user, undefined, theme);
    setProfile(loaded);
    setThemeLocal(loaded.preferences.theme);
  }, [setThemeLocal, theme]);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
  }, []);

  const saveProfileName = useCallback(async (name: string) => {
    if (!auth.currentUser) throw new Error('You must be signed in.');
    const cleanName = name.trim();
    await updateUserProfileRecord(auth.currentUser.uid, { name: cleanName });
    await updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => {});
    setProfile((prev) => (prev ? { ...prev, name: cleanName } : prev));
  }, []);

  const savePreferences = useCallback(
    async (prefs: UserPreferences) => {
      setThemeLocal(prefs.theme);
      if (!auth.currentUser) return;
      await updateUserProfileRecord(auth.currentUser.uid, { preferences: prefs });
      setProfile((prev) => (prev ? { ...prev, preferences: prefs } : prev));
    },
    [setThemeLocal]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('You must be signed in.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    setUser(auth.currentUser);
    return auth.currentUser.emailVerified;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        accessDeniedMessage,
        clearAccessDenied,
        ownerEmail: OWNER_EMAIL,
        signInWithEmail,
        signInWithGoogle,
        resetPassword,
        logout,
        saveProfileName,
        savePreferences,
        resendVerificationEmail,
        refreshVerificationStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
