import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getSession } from '../services/api';

const Auth = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null });
  const refresh = useCallback(async () => {
    setState({ loading: true, user: null });
    try {
      const { user } = await getSession();
      setState({ user });
    } catch (error) {
      setState({ user: null, error: error.message });
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  function updateUser(user) { setState({ user }); }
  async function signIn(body) { updateUser((await api('/auth/login', { method: 'POST', body })).user); }
  async function signOut() { await api('/auth/logout', { method: 'POST' }); updateUser(null); }
  return <Auth.Provider value={{ ...state, refresh, signIn, signOut, updateUser }}>{children}</Auth.Provider>;
}

export function useAuth() {
  return useContext(Auth);
}
