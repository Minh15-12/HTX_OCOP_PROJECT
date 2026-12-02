import { useState, useEffect } from 'react';
import { User } from '@/types/auth';
import { tokenStorage } from '@/services/tokenStorage';

export function useAuthStore() {
  const [user, setUserState] = useState<User | null>(() => tokenStorage.getUser());
  const [token, setTokenState] = useState<string | null>(() => tokenStorage.getToken());
  const isAuthenticated = Boolean(token && user);

  useEffect(() => {
    const handleSync = () => {
      setUserState(tokenStorage.getUser());
      setTokenState(tokenStorage.getToken());
    };
    window.addEventListener('auth-user-updated', handleSync);
    return () => window.removeEventListener('auth-user-updated', handleSync);
  }, []);

  const setAuth = (newUser: User, newToken: string) => {
    tokenStorage.setUser(newUser);
    tokenStorage.setToken(newToken);
    setUserState(newUser);
    setTokenState(newToken);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
  };

  const updateUser = (updatedUser: User) => {
    tokenStorage.setUser(updatedUser);
    setUserState(updatedUser);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
  };

  const logout = () => {
    tokenStorage.clearAll();
    setUserState(null);
    setTokenState(null);
    window.dispatchEvent(new CustomEvent('auth-user-updated'));
  };

  return {
    user,
    token,
    isAuthenticated,
    setAuth,
    updateUser,
    logout,
  };
}
