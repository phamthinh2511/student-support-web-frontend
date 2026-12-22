// Nhật ký thao tác (/admin/system-logs - FR-50, NFR-03). Nối BE khi có
// NEXT_PUBLIC_API_BASE_URL, ngược lại dùng mockAdminApi.

import { mockAdminApi } from "@/mocks"
import type { ID, LogResult, SystemLogQuery, SystemLogView, UserRole } from "@/types"
import { request, USE_BACKEND, type PageResponse } from "./http"

/** SystemLogResponse của BE (không có cột Note để tránh lộ nội dung). */
interface BackendLog {
  logId: ID
  createdAt: string
  userId: ID | null
  username: string | null
  role: UserRole | null
  action: string
  targetEntity: string | null
  targetEntityId: ID | null
  result: LogResult
  ipAddress: string | null
}

const DEFAULT_PAGE_SIZE = 50

/** Ô "Tài khoản" gõ "hệ thống" thì lọc các dòng do hệ thống tự ghi. */
const SYSTEM_WORDS = new Set(["hệ thống", "he thong", "system"])

export interface SystemLogPage {
  items: SystemLogView[]
  totalElements: number
  totalPages: number
  page: number
  size: number
}

export const systemLogsApi = {
  async listPage(q: SystemLogQuery): Promise<SystemLogPage> {
    const pageIdx = Math.max(0, q.page ?? 0)
    const size = q.size ?? DEFAULT_PAGE_SIZE
    if (!USE_BACKEND) {
      const all = await mockAdminApi.listLogs(q)
      const filtered = all.filter((l) => {
        if (q.result && l.result !== q.result) return false
        if (q.to && l.createdAt.slice(0, 10) > q.to) return false
        return true
      })
      const start = pageIdx * size
      return {
        items: filtered.slice(start, start + size),
        totalElements: filtered.length,
        totalPages: Math.max(1, Math.ceil(filtered.length / size)),
        page: pageIdx,
        size,
      }
    }
    const username = q.username?.trim()
    const page = await request<PageResponse<BackendLog>>("/admin/system-logs", {
      query: {
        username: username && SYSTEM_WORDS.has(username.toLowerCase()) ? "system" : username,
        action: q.action,
        result: q.result,
        from: q.from,
        to: q.to,
        page: pageIdx,
        size,
      },
    })
    return {
      items: page.content.map((l) => ({
        logId: l.logId,
        createdAt: l.createdAt,
        username: l.username,
        role: l.role,
        action: l.action,
        targetEntity: l.targetEntity,
        targetCode: l.targetEntityId === null ? null : `#${l.targetEntityId}`,
        result: l.result,
        ipAddress: l.ipAddress,
      })),
      totalElements: page.totalElements,
      totalPages: Math.max(1, page.totalPages),
      page: page.page,
      size: page.size,
    }
  },

  async list(q: SystemLogQuery): Promise<SystemLogView[]> {
    const res = await this.listPage({ ...q, page: 0, size: q.size ?? 100 })
    return res.items
  },

  /** Mã thao tác thực tế đã có trong nhật ký; mock dùng danh sách nhãn có sẵn. */
  async actions(): Promise<string[]> {
    if (!USE_BACKEND) return []
    return request<string[]>("/admin/system-logs/actions")
  },
}
