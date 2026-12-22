// Đăng nhập / đăng xuất cổng nhân sự. Nối BE khi có NEXT_PUBLIC_API_BASE_URL,
// ngược lại dùng tài khoản mock (cv101, admin…).

import { disableWebPush } from "@/lib/push/web-push"
import { mockApi } from "@/mocks"
import { resetSessionStores, useAuthStore } from "@/stores"
import type { AuthUser, ID, LoginRequest, UserRole } from "@/types"
import { expiryFrom, request, USE_BACKEND, type TokenPayload } from "./http"

/** LoginResponse của BE (POST /auth/staff/login). */
interface BackendLoginResponse extends TokenPayload {
  tokenType: string
  userId: ID
  username: string
  fullName?: string
  role: UserRole
  avatarUrl?: string | null
}

/** Đăng nhập và lưu phiên vào AuthStore. Trả về người dùng để điều hướng theo vai trò. */
export async function signIn(credentials: LoginRequest): Promise<AuthUser> {
  const { setSession } = useAuthStore.getState()

  if (!USE_BACKEND) {
    const res = await mockApi.login(credentials)
    setSession(res.user, res.expiresAt)
    return res.user
  }

  // /staff/login: BE chặn sinh viên và người liên hệ (STAFF_ONLY).
  const res = await request<BackendLoginResponse>("/auth/staff/login", { method: "POST", body: credentials, anonymous: true })
  const user: AuthUser = {
    userId: res.userId,
    username: res.username,
    role: res.role,
    // Chỉ tài khoản ACTIVE mới đăng nhập được (BE trả ACCOUNT_LOCKED / ACCOUNT_NOT_ACTIVATED).
    status: "ACTIVE",
    displayName: res.fullName ?? (res.role === "ADMIN" ? "Quản trị viên" : res.username),
    // CounselorID = UserID (bảng Counselors dùng chung khóa).
    counselorId: res.role === "COUNSELOR" ? res.userId : null,
    avatarUrl: res.avatarUrl ?? null,
  }
  setSession(user, expiryFrom(res.expiresIn), { accessToken: res.accessToken, refreshToken: res.refreshToken })
  return user
}

/** Thu hồi refresh token ở BE và xóa sạch toàn bộ phiên, dọn dẹp storage. */
export async function signOut(): Promise<void> {
  const refreshToken = useAuthStore.getState().tokens?.refreshToken
  // Gỡ token push trước khi thu hồi phiên (cần access token còn hiệu lực).
  await disableWebPush()
  if (USE_BACKEND && refreshToken) {
    try {
      await request("/auth/logout", { method: "POST", body: { refreshToken }, anonymous: true })
    } catch {
      // bỏ qua lỗi nếu không gọi được server
    }
  }
  resetSessionStores()
  if (typeof window !== "undefined") {
    for (const key of ["ss-auth", "ss-filters", "ss-notification-prefs"]) {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i)
      if (k && (k.startsWith("se100:") || k.startsWith("ss-"))) {
        sessionStorage.removeItem(k)
      }
    }
    window.location.assign(new URL("/login", window.location.origin).toString())
  }
}
