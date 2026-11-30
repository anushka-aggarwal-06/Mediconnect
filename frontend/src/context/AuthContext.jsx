// AUTH CONTEXT with useReducer: login state poori app me share hoti hai (prop drilling nahi).
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import * as authService from '../services/authService';
import { TOKEN_KEY } from '../services/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

const initial = { user: null, doctorProfile: null, ready: false };

export function authReducer(state, action) {
  switch (action.type) {
    case 'SET_SESSION': return { user: action.user, doctorProfile: action.doctorProfile || null, ready: true };
    case 'UPDATE_USER': return { ...state, user: action.user };
    case 'LOGOUT': return { user: null, doctorProfile: null, ready: true };
    case 'READY': return { ...state, ready: true };
    default: return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initial);
  const toast = useToast();

  // App khulte hi: token saved ho to /auth/me se user wapas lao (refresh par login na jaye)
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) { dispatch({ type: 'READY' }); return; }
    authService.me()
      .then((d) => dispatch({ type: 'SET_SESSION', user: d.user, doctorProfile: d.doctorProfile }))
      .catch(() => { localStorage.removeItem(TOKEN_KEY); dispatch({ type: 'LOGOUT' }); });
  }, []);

  const logout = useCallback(() => { localStorage.removeItem(TOKEN_KEY); dispatch({ type: 'LOGOUT' }); }, []);

  // axios interceptor 401 par ye event bhejta hai
  useEffect(() => {
    const onExpired = () => { logout(); toast.error('Your session expired. Please login again.'); };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [logout, toast]);

  const startSession = useCallback(async (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    let doctorProfile = null;
    if (data.user.role === 'doctor') doctorProfile = (await authService.me()).doctorProfile;
    dispatch({ type: 'SET_SESSION', user: data.user, doctorProfile });
    return data.user;
  }, []);

  const login = useCallback(async (email, password) => startSession(await authService.login({ email, password })), [startSession]);
  const register = useCallback(async (form) => startSession(await authService.register(form)), [startSession]);
  const setUser = useCallback((user) => dispatch({ type: 'UPDATE_USER', user }), []);

  const value = useMemo(() => ({ ...state, login, register, logout, setUser }), [state, login, register, logout, setUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
