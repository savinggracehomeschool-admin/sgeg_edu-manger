import React, { createContext, useState, useContext, useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser]                           = useState(null);
  const [isAuthenticated, setIsAuthenticated]     = useState(false);
  const [isLoadingAuth, setIsLoadingAuth]         = useState(true);
  const [isLoadingPublicSettings]                 = useState(false);
  const [authError, setAuthError]                 = useState(null);

  useEffect(() => { checkAuth(); }, []);

  async function checkAuth() {
    const token = localStorage.getItem('auth_token');
    if (!token) {
      setIsLoadingAuth(false);
      setAuthError({ type: 'auth_required', message: 'Please log in' });
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Invalid session');
      const currentUser = await res.json();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch {
      localStorage.removeItem('auth_token');
      setAuthError({ type: 'auth_required', message: 'Session expired — please log in again' });
    } finally {
      setIsLoadingAuth(false);
    }
  }

  async function login(email, password) {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Invalid credentials');
    }
    const { token, user: loggedInUser } = await res.json();
    localStorage.setItem('auth_token', token);
    setUser(loggedInUser);
    setIsAuthenticated(true);
    setAuthError(null);
  }

  function logout() {
    localStorage.removeItem('auth_token');
    setUser(null);
    setIsAuthenticated(false);
    setAuthError({ type: 'auth_required', message: 'Logged out' });
  }

  function navigateToLogin() {
    window.location.href = '/login';
  }

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      login,
      logout,
      navigateToLogin,
      checkAppState: checkAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
