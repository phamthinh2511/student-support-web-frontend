// AuthStore - thông tin phiên của người đăng nhập.
// BE (SE100-Backend) trả access/refresh token trong body thay vì cookie httpOnly,
// nên token được giữ ở đây và persist vào sessionStorage (đóng tab là mất).
// Chế độ mock không có token. Vai trò kiểm tra phía client chỉ để render UI;
// BE vẫn kiểm tra lại mọi request.

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { AuthUser, ID, UserRole } from "@/types"

type AuthStatus = "unknown" | "authenticated" | "unauthenticated"

export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

interface AuthState {
  user: AuthUser | null
  status: AuthStatus
  /** Hạn của access token; hết hạn thì http client tự làm mới bằng refresh token. */
  expiresAt: string | null
  tokens: AuthTokens | null
  /** Gọi sau khi /auth/login hoặc /auth/me thành công. */
  setSession: (user: AuthUser, expiresAt: string, tokens?: AuthTokens | null) => void
  /** Gọi sau khi /auth/refresh cấp token mới. */
  setTokens: (tokens: AuthTokens, expiresAt: string) => void
  /** Cập nhật avatar của người dùng đang đăng nhập. */
  setAvatarUrl: (avatarUrl: string | null) => void
  /** Gọi khi logout hoặc API trả 401. */
  clearSession: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      status: "unknown",
      expiresAt: null,
      tokens: null,
      setSession: (user, expiresAt, tokens = null) => set({ user, expiresAt, tokens, status: "authenticated" }),
      setTokens: (tokens, expiresAt) => set({ tokens, expiresAt }),
      setAvatarUrl: (avatarUrl) => set((state) => (state.user ? { user: { ...state.user, avatarUrl } } : state)),
      clearSession: () => set({ user: null, expiresAt: null, tokens: null, status: "unauthenticated" }),
    }),
    {
      name: "ss-auth",
      // sessionStorage: đóng tab là mất, giảm rủi ro trên máy dùng chung.
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ user, expiresAt, tokens }) => ({ user, expiresAt, tokens }),
      // Tránh lệch hydration với Server Component: gọi rehydrate() trong AuthProvider.
      skipHydration: true,
      onRehydrateStorage: () => (state) => {
        if (!state) return
        // Access token hết hạn nhưng còn refresh token thì vẫn giữ phiên: request đầu tiên sẽ tự làm mới.
        const valid = state.user && state.expiresAt && (Date.parse(state.expiresAt) > Date.now() || state.tokens?.refreshToken)
        if (valid) state.setSession(state.user!, state.expiresAt!, state.tokens)
        else state.clearSession()
      },
    },
  ),
)

// ----------------------------- Selectors -----------------------------

export const selectUser = (s: AuthState) => s.user
export const selectCounselorId = (s: AuthState): ID | null => s.user?.counselorId ?? null
export const selectHasRole = (...roles: UserRole[]) => (s: AuthState) => !!s.user && roles.includes(s.user.role)
