import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../../shared/services/api';

const AuthContext = createContext(null);
const USER_KEY = 'pc_cached_user';
const ACCESS_KEY = 'pc_access_token';
const REFRESH_KEY = 'pc_refresh_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function restore() {
      try {
        const stored = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
        if (stored) setUser(JSON.parse(stored));
        const accessToken = localStorage.getItem(ACCESS_KEY) || sessionStorage.getItem(ACCESS_KEY);
        if (!accessToken) {
          setUser(null);
          return;
        }
        const response = await apiRequest('/auth/me');
        const storage = localStorage.getItem(ACCESS_KEY) ? localStorage : sessionStorage;
        storage.setItem(USER_KEY, JSON.stringify(response.user));
        setUser(response.user);
      } catch {
        [localStorage, sessionStorage].forEach(storage => {
          [USER_KEY, ACCESS_KEY, REFRESH_KEY].forEach(key => storage.removeItem(key));
        });
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }
    restore();
  }, []);

  const saveSession = (response, remember = true) => {
    const persistent = remember ? localStorage : sessionStorage;
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(USER_KEY);
    persistent.setItem(USER_KEY, JSON.stringify(response.user));
    persistent.setItem(ACCESS_KEY, response.accessToken);
    if (response.refreshToken) persistent.setItem(REFRESH_KEY, response.refreshToken);
    setUser(response.user);
  };

  const logout = () => {
    [localStorage, sessionStorage].forEach(storage => {
      [USER_KEY, ACCESS_KEY, REFRESH_KEY].forEach(key => storage.removeItem(key));
    });
    setUser(null);
  };

  const value = useMemo(() => ({ user, isLoading, saveSession, logout }), [user, isLoading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
