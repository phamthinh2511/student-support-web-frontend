// AuthStore - thông tin phiên của người đăng nhập.
// Token KHÔNG lưu ở đây: BE đặt cookie httpOnly (NFR-01). Store chỉ giữ hồ sơ
// người dùng để render UI và kiểm tra vai trò phía client (BE vẫn kiểm tra lại).

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { AuthUser, ID, UserRole } from "@/types"

type AuthStatus = "unknown" | "authenticated" | "unauthenticated"

interface AuthState {
  user: AuthUser | null
  status: AuthStatus
  expiresAt: string | null
  /** Gọi sau khi /auth/login hoặc /auth/me thành công. */
  setSession: (user: AuthUser, expiresAt: string) => void
  /** Gọi khi logout hoặc API trả 401. */
  clearSession: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      status: "unknown",
      expiresAt: null,
      setSession: (user, expiresAt) => set({ user, expiresAt, status: "authenticated" }),
      clearSession: () => set({ user: null, expiresAt: null, status: "unauthenticated" }),
    }),
    {
      name: "ss-auth",
      // sessionStorage: đóng tab là mất, giảm rủi ro trên máy dùng chung.
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ user, expiresAt }) => ({ user, expiresAt }),
      // Tránh lệch hydration với Server Component: gọi rehydrate() trong AuthProvider.
      skipHydration: true,
      onRehydrateStorage: () => (state) => {
        if (!state) return
        const valid = state.user && state.expiresAt && Date.parse(state.expiresAt) > Date.now()
        if (valid) state.setSession(state.user!, state.expiresAt!)
        else state.clearSession()
      },
    },
  ),
)

// ----------------------------- Selectors -----------------------------

export const selectUser = (s: AuthState) => s.user
export const selectCounselorId = (s: AuthState): ID | null => s.user?.counselorId ?? null
export const selectHasRole = (...roles: UserRole[]) => (s: AuthState) => !!s.user && roles.includes(s.user.role)
