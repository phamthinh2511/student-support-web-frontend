// Quản lý tài khoản (/admin/users). Nối BE khi có NEXT_PUBLIC_API_BASE_URL,
// ngược lại dùng mockAdminApi.

import { mockAdminApi } from "@/mocks"
import type { AdminUserDetail, AdminUserListItem, ApiError, AdminUserQuery, CreateCounselorRequest, ID, UserRole, UserStatus } from "@/types"
import { request, USE_BACKEND, type PageResponse } from "./http"

/** UserSummaryResponse / UserDetailResponse của BE (LocalDateTime không có múi giờ). */
interface BackendUser {
  userId: ID
  username: string
  fullName: string | null
  avatarUrl?: string | null
  role: UserRole
  status: UserStatus
  createdAt: string
}

/** BE tối đa 100 dòng/trang; màn quản trị hiện lấy trang đầu. */
const PAGE_SIZE = 100

const toListItem = (u: BackendUser): AdminUserListItem => ({
  userId: u.userId,
  username: u.username,
  fullName: u.fullName ?? (u.role === "ADMIN" ? "Quản trị viên" : u.username),
  avatarUrl: u.avatarUrl ?? null,
  role: u.role,
  status: u.status,
  createdAt: u.createdAt,
})

export interface CreatedAccount {
  user: AdminUserListItem
  /** BE sinh mật khẩu tạm và chỉ trả về một lần; mock không có. */
  temporaryPassword: string | null
}

export const adminUsersApi = {
  async list(q: AdminUserQuery): Promise<AdminUserListItem[]> {
    if (!USE_BACKEND) return mockAdminApi.listUsers(q)
    const page = await request<PageResponse<BackendUser>>("/admin/users", {
      query: { keyword: q.q, role: q.role, status: q.status, size: PAGE_SIZE, sort: "createdAt,desc" },
    })
    // Việc cần xử lý (chờ kích hoạt) lên đầu như bản mock.
    return page.content.map(toListItem).sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"))
  },

  /** BE bắt buộc lý do (ghi System_Logs) và chặn bước chuyển không hợp lệ. */
  async setStatus(userId: ID, status: "ACTIVE" | "LOCKED", reason: string): Promise<AdminUserListItem> {
    if (!USE_BACKEND) return mockAdminApi.setUserStatus(userId, status)
    return toListItem(await request<BackendUser>(`/admin/users/${userId}/status`, { method: "PATCH", body: { status, reason } }))
  },

  /** Từ chối tài khoản chờ kích hoạt = xóa mềm (BR-10). */
  async reject(userId: ID, reason: string): Promise<{ userId: ID }> {
    if (!USE_BACKEND) return mockAdminApi.rejectUser(userId)
    await request<void>(`/admin/users/${userId}`, { method: "DELETE", body: { reason } })
    return { userId }
  },

  async detail(userId: ID): Promise<AdminUserDetail> {
    if (!USE_BACKEND) {
      const list = await mockAdminApi.listUsers({})
      const found = list.find((u) => u.userId === userId)
      if (!found) throw { code: "NOT_FOUND", message: "Không tìm thấy tài khoản" }
      return {
        userId: found.userId,
        username: found.username,
        fullName: found.fullName,
        role: found.role,
        status: found.status,
        createdAt: found.createdAt,
        updatedAt: null,
        deletedAt: null,
      }
    }
    return request<AdminUserDetail>(`/admin/users/${userId}`)
  },

  async resetPassword(userId: ID, reason: string): Promise<{ account: AdminUserListItem; temporaryPassword: string }> {
    if (!USE_BACKEND) {
      throw { code: "VALIDATION_ERROR", message: "Chế độ mock không hỗ trợ đặt lại mật khẩu." }
    }
    const res = await request<{ account: BackendUser; temporaryPassword: string }>(
      `/admin/users/${userId}/reset-password`,
      { method: "POST", body: { reason } },
    )
    return { account: toListItem(res.account), temporaryPassword: res.temporaryPassword }
  },

  async createCounselor(req: CreateCounselorRequest): Promise<CreatedAccount> {
    if (!USE_BACKEND) return { user: await mockAdminApi.createCounselor(req), temporaryPassword: null }
    const res = await request<{ account: BackendUser; temporaryPassword: string }>("/admin/users/staff", {
      method: "POST",
      body: { ...req, role: "COUNSELOR" },
    }).catch((err: ApiError) => {
      // USER_EXISTED: gắn vào ô tên đăng nhập như lỗi validate.
      throw err.details?.backendCode === 2002 ? { ...err, fieldErrors: { username: [err.message] } } : err
    })
    return { user: toListItem(res.account), temporaryPassword: res.temporaryPassword }
  },
}
