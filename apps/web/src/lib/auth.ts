import { create } from 'zustand';
import type { AuthUser } from '@skillswap/shared';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  isBooting: boolean;
  setSession: (accessToken: string, user: AuthUser) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  setBooting: (booting: boolean) => void;
}

/**
 * Access token is intentionally kept in memory only (never localStorage).
 */
export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  isBooting: true,
  setSession: (accessToken, user) => set({ accessToken, user, isBooting: false }),
  setUser: (user) => set({ user }),
  clearSession: () => set({ accessToken: null, user: null, isBooting: false }),
  setBooting: (isBooting) => set({ isBooting }),
}));
