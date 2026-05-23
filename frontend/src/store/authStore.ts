import { create } from "zustand";
import { persist } from "zustand/middleware";
export type UserRole = "admin" | "guard" | "fan" | "vip";
export interface AuthUser { id: number; email: string; full_name: string; role: UserRole; badge_number?: string; assigned_zone?: string; seat_number?: string; }
interface AuthState { token: string | null; user: AuthUser | null; setToken: (t: string) => void; setUser: (u: AuthUser) => void; logout: () => void; isAuthenticated: () => boolean; }
export const useAuthStore = create<AuthState>()(persist((set, get) => ({ token: null, user: null, setToken: (token) => set({ token }), setUser: (user) => set({ user }), logout: () => set({ token: null, user: null }), isAuthenticated: () => !!get().token, }), { name: "crowdsense-auth" }));
