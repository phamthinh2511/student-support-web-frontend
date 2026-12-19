// Tài khoản đang đăng nhập: xem thông tin (GET /auth/me) và tự đổi mật khẩu (PUT /auth/me/password).

import { useAuthStore } from "@/stores"
import type { UserRole, UserStatus } from "@/types"
import { request, requestFormData, USE_BACKEND } from "./http"

/** MeResponse của BE; specialization / internalPhone chỉ có với chuyên viên. */
export interface AccountInfo {
  userId: number
  username: string
  role: UserRole
  status: UserStatus
  fullName: string | null
  avatarUrl?: string | null
  specialization?: string | null
  internalPhone?: string | null
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
  confirmNewPassword: string
}

export const ACCOUNT_QUERY_KEY = ["account-me"] as const

/** Khớp PasswordPolicy.java: 8–72 ký tự, có chữ hoa, chữ thường và chữ số. */
export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 8 || pw.length > 72) return "Mật khẩu phải từ 8 đến 72 ký tự."
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return "Mật khẩu phải có ít nhất 1 chữ hoa, 1 chữ thường và 1 chữ số."
  return null
}

export const accountApi = {
  async me(): Promise<AccountInfo> {
    if (USE_BACKEND) return request<AccountInfo>("/auth/me")
    const user = useAuthStore.getState().user
    return {
      userId: user?.userId ?? 0,
      username: user?.username ?? "",
      role: user?.role ?? "COUNSELOR",
      status: "ACTIVE",
      fullName: user?.displayName ?? null,
    }
  },

  async changePassword(payload: ChangePasswordPayload): Promise<void> {
    if (USE_BACKEND) {
      await request<void>("/auth/me/password", { method: "PUT", body: payload })
    }
  },

  async uploadAvatar(file: File): Promise<{ avatarUrl: string }> {
    if (!USE_BACKEND) {
      return { avatarUrl: URL.createObjectURL(file) }
    }
    const fd = new FormData()
    fd.append("file", file)
    return requestFormData<{ avatarUrl: string }>("/auth/me/avatar", fd)
  },

  async deleteAvatar(): Promise<void> {
    if (USE_BACKEND) {
      await request<void>("/auth/me/avatar", { method: "DELETE" })
    }
  },
}
