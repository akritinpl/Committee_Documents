import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { jwtDecode } from "jwt-decode"; 
import api from '../api';


const AuthContext = createContext();

export function AuthProvider({ children }) {
  // Basic user profile is persisted; access token stays in memory only.
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(null);
  const [isStaff, setIsStaff] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const refreshTimeoutId = useRef(null);

  const clearRefreshTimer = () => {
    if (refreshTimeoutId.current) {
      clearTimeout(refreshTimeoutId.current);
      refreshTimeoutId.current = null;
    }
  };

  const scheduleRefresh = (accessToken) => {
    clearRefreshTimer();

    if (!accessToken) return;

    try {
      const [, payloadBase64] = accessToken.split('.');
      const payloadJson = atob(payloadBase64);
      const payload = JSON.parse(payloadJson);

      if (!payload.exp) return;

      const expiresAt = payload.exp * 1000; // seconds -> ms
      const now = Date.now();
      // Refresh 30 seconds before expiry
      const timeout = expiresAt - now - 30_000;

      if (timeout <= 0) {
        refreshAccessToken();
        return;
      }

      refreshTimeoutId.current = setTimeout(() => {
        refreshAccessToken();
      }, timeout);
    } catch {
      // If decoding fails, skip scheduling; token will naturally fail and user
      // will be treated as logged out on the next refresh attempt.
    }
  };

  const logout = () => {
    clearRefreshTimer();
    setUser(null);
    setToken(null);
    try {
      localStorage.removeItem('user');
    } catch {
      // ignore storage errors
    }
    // Optionally, you can call a backend logout endpoint here to clear cookies.
  };

  const refreshAccessToken = async () => {
    try {
      const { data } = await api.refreshAccessToken();

      if (!data?.access) {
        logout();
        return;
      }

      setToken(data.access);
      scheduleRefresh(data.access);
    } catch {
      // If refresh fails (missing/expired refresh cookie), log the user out.
      logout();
    }
  };

  const login = (userData, accessToken) => {
    setUser(userData);
    setToken(accessToken);

    try {
      localStorage.setItem('user', JSON.stringify(userData));
    } catch {
      // ignore storage errors
    }

    scheduleRefresh(accessToken);
  };

  useEffect(() => {
    let cancelled = false;

    const bootstrapAuth = async () => {
      // On first load, if we have a stored user, try to get a fresh access token
      // using the HttpOnly refresh cookie. This makes login persistent.
      const stored = (() => {
        try {
          const raw = localStorage.getItem('user');
          return raw ? JSON.parse(raw) : null;
        } catch {
          return null;
        }
      })();

      if (stored) {
        setUser(stored);
        await refreshAccessToken();
      }

      if (!cancelled) setAuthReady(true);
    };

    bootstrapAuth();

    return () => {
      cancelled = true;
      clearRefreshTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token) {
      setIsStaff(false);
      return;
    }

    try {
      const decoded = jwtDecode(token);
      setIsStaff(!!decoded.is_staff);
    } catch {
      setIsStaff(false);
    }
  }, [token]);

  return (
    <AuthContext.Provider value={{ user, token, isStaff, authReady, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// custom hook to use auth anywhere
export function useAuth() {
  return useContext(AuthContext);
}