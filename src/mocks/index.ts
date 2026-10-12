import type {
  ApiError,
  AppointmentListItem,
  AuthUser,
  CounselorRuntimeConfig,
  ID,
  LoginRequest,
  LoginResponse,
  Paginated,
  RequestDetail,
  RequestListItem,
  RequestListQuery,
} from "@/types"
import {
  buildAppointmentListItem,
  buildAvailabilitySlots,
  buildCurrentShift,
  buildInAppNotifications,
  buildProfileDetail,
  buildProfileListItem,
  buildRequestDetail,
  buildRequestListItem,
  buildSessionDetail,
  buildSubstituteView,
} from "./builders"
import * as db from "./db"

export { db }
export { MOCK_NOW } from "./clock"

// ----------------------------- Fixture dựng sẵn ----------------------

export const mockAuthUser: AuthUser = {
  userId: db.ME_COUNSELOR_ID,
  username: "cv101",
  role: "COUNSELOR",
  status: "ACTIVE",
  displayName: "Nguyễn Thị Lan",
  counselorId: db.ME_COUNSELOR_ID,
}

export const mockRuntimeConfig: CounselorRuntimeConfig = {
  config: db.systemConfig,
  serviceHours: db.serviceHours,
}

export const mockCounselors = db.counselors.map(({ counselorId, fullName }) => ({ counselorId, fullName }))

export const mockRequestList: RequestListItem[] = db.supportRequests.map((r) => buildRequestListItem(r.requestId))

export const mockRequestDetails: Record<ID, RequestDetail> = Object.fromEntries(
  db.supportRequests.map((r) => [r.requestId, buildRequestDetail(r.requestId)]),
)

/** Lịch của tôi + lịch tôi thay buổi (US17). */
export const mockAppointments: AppointmentListItem[] = db.appointments
  .filter((a) => a.counselorId === db.ME_COUNSELOR_ID || a.substituteCounselorId === db.ME_COUNSELOR_ID)
  .map((a) => buildAppointmentListItem(a.appointmentId))
  .sort((a, b) => a.startTime.localeCompare(b.startTime))

/** FR-22: lịch vắng mặt -> danh sách cần liên hệ lại. */
export const mockRecontactAppointments = mockAppointments.filter((a) => a.status === "NO_SHOW")

export const mockSubstituteViews = mockAppointments
  .filter((a) => a.isSubstituteForMe)
  .map((a) => buildSubstituteView(a.appointmentId))

export const mockAvailability = buildAvailabilitySlots()

/** FR-50: chuyên viên chỉ thấy hồ sơ mình phụ trách. */
export const mockProfiles = db.supportProfiles
  .filter((p) => p.assignedCounselorId === db.ME_COUNSELOR_ID)
  .map((p) => buildProfileListItem(p.profileId))

export const mockProfileDetail = (id: ID) => buildProfileDetail(id)
export const mockSessionDetail = (id: ID) => buildSessionDetail(id)
export const mockNotifications = buildInAppNotifications()
export const mockCurrentShift = buildCurrentShift()

// ----------------------------- Mock API tối giản ---------------------
// Dùng làm queryFn cho TanStack Query khi chưa có BE:
//   useQuery({ queryKey: ["requests", q], queryFn: () => mockApi.listRequests(q) })

const delay = <T,>(value: T, ms = 300) => new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))
const fail = (error: ApiError, ms = 300) => new Promise<never>((_, reject) => setTimeout(() => reject(error), ms))

function matches(item: RequestListItem, q: RequestListQuery): boolean {
  if (q.status?.length && !q.status.includes(item.status)) return false
  if (q.source?.length && !q.source.includes(item.source)) return false
  if (q.severity?.length && !q.severity.includes(item.severityLevel ?? "UNSET")) return false
  if (q.issueGroup?.length && (!item.issueGroup || !q.issueGroup.includes(item.issueGroup))) return false
  if (q.isOutOfHours !== undefined && item.isOutOfHours !== q.isOutOfHours) return false
  if (!q.includeFalseSOS && item.isFalseSOS) return false
  if (q.assignee === "me" && item.assignedTo?.counselorId !== db.ME_COUNSELOR_ID) return false
  if (q.assignee === "unassigned" && item.assignedTo) return false
  if (typeof q.assignee === "number" && item.assignedTo?.counselorId !== q.assignee) return false
  if (q.q) {
    const needle = q.q.toLowerCase()
    const hay = `${item.requestCode} ${item.student.studentCode} ${item.student.fullName}`.toLowerCase()
    if (!hay.includes(needle)) return false
  }
  return true
}

/**
 * Mật khẩu dùng chung cho mọi tài khoản mock khi chưa có BE.
 * Tài khoản: "cv101" (chuyên viên Nguyễn Thị Lan), "cv102"… hoặc "admin".
 */
export const MOCK_PASSWORD = "tamAn@2026"

export const mockApi = {
  /** POST /auth/login: chỉ chuyên viên và quản trị viên được vào cổng web. */
  login({ username, password }: LoginRequest): Promise<LoginResponse> {
    const user = db.users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase())
    if (!user || password !== MOCK_PASSWORD) {
      return fail({ code: "UNAUTHENTICATED", message: "Tài khoản hoặc mật khẩu không đúng." }, 600)
    }
    if (user.role !== "COUNSELOR" && user.role !== "ADMIN") {
      return fail({ code: "FORBIDDEN", message: "Cổng này chỉ dành cho chuyên viên và quản trị viên. Sinh viên vui lòng dùng ứng dụng di động." }, 600)
    }
    if (user.status !== "ACTIVE") {
      return fail({ code: "ACCOUNT_LOCKED", message: "Tài khoản đang bị khóa. Liên hệ quản trị viên để mở lại." }, 600)
    }
    const counselor = db.counselors.find((c) => c.counselorId === user.userId)
    return delay(
      {
        user: {
          userId: user.userId,
          username: user.username,
          role: user.role,
          status: user.status,
          displayName: counselor?.fullName ?? "Quản trị viên",
          counselorId: counselor?.counselorId ?? null,
        },
        expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
      },
      600,
    )
  },

  me: () => delay({ user: mockAuthUser, expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString() }),

  listRequests(q: RequestListQuery = {}): Promise<Paginated<RequestListItem>> {
    const page = q.page ?? 1
    const pageSize = q.pageSize ?? 50
    const all = mockRequestList.filter((i) => matches(i, q))
    return delay({ items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: all.length })
  },

  getRequest(id: ID): Promise<RequestDetail> {
    const detail = mockRequestDetails[id]
    return detail ? delay(detail) : fail({ code: "NOT_FOUND", message: "Không tìm thấy sự kiện." })
  },

  /** Mô phỏng 409 khi 2 chuyên viên cùng bấm "Đã tiếp nhận". */
  acknowledge(id: ID) {
    const detail = mockRequestDetails[id]
    if (!detail) return fail({ code: "NOT_FOUND", message: "Không tìm thấy sự kiện." })
    if (detail.acknowledgedAt) {
      return fail({ code: "ALREADY_ACKNOWLEDGED", message: `Sự kiện đã được ${detail.assignee?.fullName ?? "người khác"} tiếp nhận.` })
    }
    const now = new Date().toISOString()
    return delay({
      request: { requestId: id, status: "ACKNOWLEDGED" as const, assignedTo: db.ME_COUNSELOR_ID, acknowledgedAt: now, updatedAt: now },
    })
  },

  listAppointments: () => delay(mockAppointments),
  listAvailability: () => delay(mockAvailability),
  listProfiles: () => delay(mockProfiles),
  listNotifications: () => delay(mockNotifications),
  currentShift: () => delay(mockCurrentShift),
  runtimeConfig: () => delay(mockRuntimeConfig),
}
