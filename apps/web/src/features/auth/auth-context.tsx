import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type { UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  clearSession: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user = null, isLoading } = useQuery<UserProfile | null>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => {
      try {
        return await apiRequest<UserProfile>('/auth/me');
      } catch {
        return null;
      }
    },
    retry: false,
    staleTime: 60 * 1000,
  });

  const setUser = React.useCallback(
    (next: UserProfile | null) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, next);
    },
    [queryClient],
  );

  const login = React.useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ user: UserProfile }>('/auth/login', {
        method: 'POST',
        body: { email, password },
        skipAuthRefresh: true,
      });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, res.user);
      return res.user;
    },
    [queryClient],
  );

  const clearSession = React.useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
    queryClient.removeQueries({
      predicate: (query) =>
        query.queryKey[0] !== AUTH_ME_QUERY_KEY[0] ||
        query.queryKey[1] !== AUTH_ME_QUERY_KEY[1],
    });
  }, [queryClient]);

  const logout = React.useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const value = React.useMemo(
    () => ({ user, isLoading, login, logout, clearSession, setUser }),
    [user, isLoading, login, logout, clearSession, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
