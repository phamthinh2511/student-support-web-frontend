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

const DEFAULT_PAGE_SIZE = 20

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

export interface AdminUserPage {
  items: AdminUserListItem[]
  totalElements: number
  totalPages: number
  page: number
  size: number
}

export interface AdminUserStats {
  total: number
  totalByRole: Partial<Record<UserRole, number>>
  totalByStatus: Partial<Record<UserStatus, number>>
  byRoleAndStatus: Partial<Record<UserRole, Partial<Record<UserStatus, number>>>>
}

export const adminUsersApi = {
  async listPage(q: AdminUserQuery): Promise<AdminUserPage> {
    const pageIdx = Math.max(0, q.page ?? 0)
    const size = q.size ?? DEFAULT_PAGE_SIZE
    if (!USE_BACKEND) {
      const all = await mockAdminApi.listUsers(q)
      const start = pageIdx * size
      return {
        items: all.slice(start, start + size),
        totalElements: all.length,
        totalPages: Math.max(1, Math.ceil(all.length / size)),
        page: pageIdx,
        size,
      }
    }
    const page = await request<PageResponse<BackendUser>>("/admin/users", {
      query: { keyword: q.q, role: q.role, status: q.status, page: pageIdx, size, sort: "createdAt,desc" },
    })
    return {
      items: page.content.map(toListItem),
      totalElements: page.totalElements,
      totalPages: Math.max(1, page.totalPages),
      page: page.page,
      size: page.size,
    }
  },

  async list(q: AdminUserQuery): Promise<AdminUserListItem[]> {
    const res = await this.listPage({ ...q, page: 0, size: q.size ?? 100 })
    return res.items.sort((a, b) => Number(b.status === "PENDING") - Number(a.status === "PENDING"))
  },

  async stats(): Promise<AdminUserStats> {
    if (!USE_BACKEND) {
      const all = await mockAdminApi.listUsers({})
      const totalByRole: Partial<Record<UserRole, number>> = {}
      const totalByStatus: Partial<Record<UserStatus, number>> = {}
      const byRoleAndStatus: Partial<Record<UserRole, Partial<Record<UserStatus, number>>>> = {}
      for (const u of all) {
        totalByRole[u.role] = (totalByRole[u.role] ?? 0) + 1
        totalByStatus[u.status] = (totalByStatus[u.status] ?? 0) + 1
        const roleBucket = byRoleAndStatus[u.role] ?? {}
        roleBucket[u.status] = (roleBucket[u.status] ?? 0) + 1
        byRoleAndStatus[u.role] = roleBucket
      }
      return { total: all.length, totalByRole, totalByStatus, byRoleAndStatus }
    }
    return request<AdminUserStats>("/admin/users/stats")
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
