import type { UserRole } from "@/types"

/** Trang chủ theo vai trò: quản trị viên không vào bàn làm việc chuyên viên. */
export function homeFor(role: UserRole): string {
  return role === "ADMIN" ? "/admin/accounts" : "/"
}

/**
 * Đích sau đăng nhập. Chỉ nhận đường dẫn nội bộ (chặn ?next=https://…) và
 * đúng khu vực của vai trò; sai thì về trang chủ của vai trò đó.
 */
export function safeNext(raw: string | null, role: UserRole): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return homeFor(role)
  const isAdminArea = raw === "/admin" || raw.startsWith("/admin/")
  return isAdminArea === (role === "ADMIN") ? raw : homeFor(role)
}
