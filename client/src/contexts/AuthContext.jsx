import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import authService from '../services/authService.js';
import {
  clearStoredAuthSession,
  getStoredAuthSession,
  setStoredAuthSession
} from '../services/auth/authStorage.js';
import { logoutFirebaseSession } from '../services/auth/firebaseAuth.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState('');
  const [user, setUser] = useState(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const { token: storedToken, user: storedUser, rememberMe: storedRememberMe } = getStoredAuthSession();

    if (!storedToken) {
      setIsAuthReady(true);
      return;
    }

    setToken(storedToken);
    setUser(storedUser);
    setRememberMe(storedRememberMe);

    const hydrateUser = async () => {
      try {
        const currentUser = (await authService.me()) || storedUser;
        setUser(currentUser);
        setStoredAuthSession({ token: storedToken, user: currentUser, rememberMe: storedRememberMe });
      } catch (_error) {
        clearStoredAuthSession();
        setToken('');
        setUser(null);
        setRememberMe(true);
      } finally {
        setIsAuthReady(true);
      }
    };

    hydrateUser();
  }, []);

  const login = async (credentials, options = {}) => {
    const shouldRemember = options.rememberMe !== false;
    const data = await authService.login(credentials);

    if (!data?.token || !data?.user) {
      throw new Error('Login response is invalid.');
    }

    setStoredAuthSession({ ...data, rememberMe: shouldRemember });
    setToken(data.token);
    setUser(data.user);
    setRememberMe(shouldRemember);
    return data;
  };

  const register = async (payload, options = {}) => {
    const shouldRemember = options.rememberMe !== false;
    const data = await authService.register(payload);

    if (!data?.token || !data?.user) {
      throw new Error('Register response is invalid.');
    }

    setStoredAuthSession({ ...data, rememberMe: shouldRemember });
    setToken(data.token);
    setUser(data.user);
    setRememberMe(shouldRemember);
    return data;
  };

  const loginWithGoogle = async (googleAuthPayload, options = {}) => {
    const shouldRemember = options.rememberMe !== false;
    const data = await authService.loginWithGoogle(googleAuthPayload);
    if (!data?.token || !data?.user) {
      throw new Error('Google login response is invalid.');
    }

    setStoredAuthSession({ ...data, rememberMe: shouldRemember });
    setToken(data.token);
    setUser(data.user);
    setRememberMe(shouldRemember);
    return data;
  };

  const refreshUser = async () => {
    const currentUser = await authService.me();
    const session = getStoredAuthSession();

    if (session.token && currentUser) {
      setStoredAuthSession({ token: session.token, user: currentUser, rememberMe: session.rememberMe });
      setUser(currentUser);
    }

    return currentUser;
  };

  const updateCurrentUser = (nextUser) => {
    const session = getStoredAuthSession();
    if (session.token && nextUser) {
      setStoredAuthSession({ token: session.token, user: nextUser, rememberMe: session.rememberMe });
    }
    setUser(nextUser);
  };

  const logout = () => {
    clearStoredAuthSession();
    setToken('');
    setUser(null);
    setRememberMe(true);
    logoutFirebaseSession().catch(() => {
      // ignore firebase signout errors
    });
  };

  const value = useMemo(
    () => ({
      token,
      user,
      rememberMe,
      isAuthReady,
      isAuthenticated: Boolean(token),
      login,
      loginWithGoogle,
      register,
      refreshUser,
      updateCurrentUser,
      logout
    }),
    [token, user, rememberMe, isAuthReady]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }

  return context;
}