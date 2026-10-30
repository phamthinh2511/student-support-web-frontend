import type { ApiError, AuthUser, LoginRequest, LoginResponse } from "@/types"

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1"

export interface BackendApiResponse<T> {
  code: number
  message: string
  data: T
}

export interface BackendStaffLoginData {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  userId: number
  username: string
  fullName: string | null
  studentCode: string | null
  role: "ADMIN" | "COUNSELOR" | "STUDENT" | "CONTACT"
}

export const authApi = {
  /**
   * Gọi API đăng nhập cổng nhân sự (ADMIN & COUNSELOR).
   */
  async staffLogin({ username, password }: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/staff/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      })

      const json: BackendApiResponse<BackendStaffLoginData> = await response.json()

      if (!response.ok) {
        throw {
          code: "UNAUTHENTICATED",
          message: json.message || "Tài khoản hoặc mật khẩu không chính xác.",
        } as ApiError
      }

      const data = json.data
      // Lưu accessToken và refreshToken vào localStorage/sessionStorage để các request sau dùng
      if (typeof window !== "undefined") {
        sessionStorage.setItem("access_token", data.accessToken)
        sessionStorage.setItem("refresh_token", data.refreshToken)
      }

      const authUser: AuthUser = {
        userId: data.userId,
        username: data.username,
        role: data.role as any,
        status: "ACTIVE",
        displayName: data.fullName || (data.role === "ADMIN" ? "Quản trị viên" : "Chuyên viên"),
        counselorId: data.role === "COUNSELOR" ? data.userId : null,
      }

      // Thời hạn hết hạn tính từ expiresIn (giây)
      const expiresAt = new Date(Date.now() + (data.expiresIn || 86400) * 1000).toISOString()

      return {
        user: authUser,
        expiresAt,
      }
    } catch (err: any) {
      if (err.message === "Failed to fetch" || err.name === "TypeError") {
        throw {
          code: "INTERNAL_ERROR",
          message: "Không thể kết nối đến máy chủ Backend (cổng 8080). Vui lòng đảm bảo Backend đang chạy.",
        } as ApiError
      }
      throw err
    }
  },

  /**
   * Đăng xuất khỏi hệ thống: thu hồi refresh token trên backend và dọn sạch storage.
   */
  async logout(): Promise<void> {
    const refreshToken = typeof window !== "undefined" ? sessionStorage.getItem("refresh_token") : null
    if (refreshToken) {
      try {
        await fetch(`${API_BASE_URL}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        })
      } catch {
        // bỏ qua lỗi nếu không gọi được server
      }
    }
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("access_token")
      sessionStorage.removeItem("refresh_token")
      sessionStorage.removeItem("ss-auth")
      sessionStorage.clear()
      localStorage.clear()
    }
  },
}
