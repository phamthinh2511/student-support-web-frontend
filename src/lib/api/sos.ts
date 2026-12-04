// Tiếp nhận SOS (/counselor/sos - FR-28, FR-29). Nối BE khi có NEXT_PUBLIC_API_BASE_URL,
// ngược lại dùng mock. BE tự báo dự phòng sau BackupEscalationMinutes (mặc định 3 phút)
// nếu chưa ai tiếp nhận; web chỉ cần tải lại định kỳ để thấy backupNotifiedAt.

import { mockCounselorApi, mockRequestList } from "@/mocks"
import type { CallResult, CallTarget, ID, RequestActionType, RequestDetail, RequestListItem, RequestStatus } from "@/types"
import { request, USE_BACKEND } from "./http"

/** CounselorSosResponse của BE (LocalDateTime không có múi giờ). */
interface BackendSos {
  requestId: ID
  requestCode: string
  status: RequestStatus
  studentId: ID
  studentCode: string
  studentName: string
  contactPhone: string | null
  latitude: number | null
  longitude: number | null
  triggeredAt: string | null
  createdAt: string
  backupDueAt: string | null
  backupNotifiedAt: string | null
  acknowledgedAt: string | null
  assignedToId: ID | null
  assignedToName: string | null
  assignedToMe: boolean
  overdueDueAt: string | null
  escalatedToSupervisorAt: string | null
  falseSos: boolean
  falseSosReason: string | null
  resolutionNote: string | null
  closedAt: string | null
  hasStudentCallLog: boolean
  /** Chỉ có ở GET chi tiết */
  callLogs: { callId: ID; targetType: CallTarget; result: CallResult; note: string | null; calledAt: string; calledByName: string | null }[] | null
  actions: { actionId: ID; actionType: string; note: string | null; performedAt: string; performedByName: string | null }[] | null
}

/** Chu kỳ tải lại: BE chưa có realtime, 10s đủ để thấy khóa và leo thang kịp thời. */
export const SOS_POLL_MS = 10_000

const assignee = (s: BackendSos) =>
  s.assignedToId === null ? null : { counselorId: s.assignedToId, fullName: s.assignedToName ?? "Chuyên viên" }

const student = (s: BackendSos) => ({
  studentId: s.studentId,
  studentCode: s.studentCode,
  fullName: s.studentName,
  faculty: null,
  phoneNumber: s.contactPhone,
  isPhoneVerified: false,
})

// BE chưa trả cảnh báo người liên hệ / bàn giao chi tiết: để giá trị rỗng an toàn.
const toListItem = (s: BackendSos): RequestListItem => ({
  requestId: s.requestId,
  requestCode: s.requestCode,
  source: "STUDENT_SOS",
  status: s.status,
  severityLevel: null,
  issueGroup: null,
  descriptionPreview: null,
  student: student(s),
  assignedTo: assignee(s),
  profileId: null,
  isOutOfHours: false,
  isFalseSOS: s.falseSos,
  createdAt: s.createdAt,
  acknowledgedAt: s.acknowledgedAt,
  backupNotifiedAt: s.backupNotifiedAt,
  escalatedToSupervisorAt: s.escalatedToSupervisorAt,
  closedAt: s.closedAt,
  updatedAt: null,
  alertSummary: { total: 0, delivered: 0, failed: 0, blocked: 0, acknowledged: 0, usedSchoolFallback: false },
  hasStudentCallLog: s.hasStudentCallLog,
  lastCallResult: null,
  unreadStudentUpdates: 0,
  internalNoteCount: 0,
})

const toDetail = (s: BackendSos): RequestDetail => ({
  requestId: s.requestId,
  requestCode: s.requestCode,
  idempotencyKey: null,
  profileId: null,
  studentId: s.studentId,
  source: "STUDENT_SOS",
  createdBy: s.studentId,
  assignedTo: s.assignedToId,
  shiftId: null,
  issueGroup: null,
  description: s.latitude !== null && s.longitude !== null ? `Vị trí khi gửi: ${s.latitude}, ${s.longitude}` : null,
  contactPhone: s.contactPhone,
  isOutOfHours: false,
  severityLevel: null,
  severityDecidedBy: null,
  severityDecidedAt: null,
  status: s.status,
  acknowledgedAt: s.acknowledgedAt,
  backupNotifiedAt: s.backupNotifiedAt,
  escalatedToSupervisorAt: s.escalatedToSupervisorAt,
  verifyResult: null,
  isFalseSOS: s.falseSos,
  falseSOSReason: s.falseSosReason,
  falseSOSMarkedBy: null,
  falseSOSMarkedAt: null,
  resolutionNote: s.resolutionNote,
  closedBy: null,
  closedAt: s.closedAt,
  createdAt: s.createdAt,
  updatedAt: null,
  deletedAt: null,
  student: {
    ...student(s),
    email: "",
    isEmailVerified: false,
    dateOfBirth: null,
    gender: null,
    university: null,
    major: null,
    admissionYear: null,
    currentAddress: null,
    createdAt: s.createdAt,
    updatedAt: null,
    deletedAt: null,
    contacts: [],
  },
  assignee: assignee(s),
  severityDecidedByCounselor: null,
  shift: null,
  updates: [],
  // Tên người thực hiện là thứ duy nhất web hiển thị; id để 0 vì BE không trả.
  actions: (s.actions ?? []).map((a) => ({
    actionId: a.actionId,
    requestId: s.requestId,
    actionType: a.actionType as RequestActionType,
    note: a.note,
    performedBy: 0,
    performedAt: a.performedAt,
    performer: { counselorId: 0, fullName: a.performedByName ?? "Chuyên viên" },
  })),
  handovers: [],
  callLogs: (s.callLogs ?? []).map((c) => ({
    callId: c.callId,
    requestId: s.requestId,
    targetType: c.targetType,
    contactId: null,
    calledBy: 0,
    calledAt: c.calledAt,
    result: c.result,
    note: c.note,
    caller: { counselorId: 0, fullName: c.calledByName ?? "Chuyên viên" },
    contactName: null,
    contactPriority: null,
  })),
  alerts: [],
  latestSurvey: null,
  profile: null,
})

export const sosApi = {
  /** SOS chưa đóng, mới nhất trước. Mock: toàn bộ hàng đợi như trước. */
  async list(): Promise<RequestListItem[]> {
    if (!USE_BACKEND) return mockRequestList
    return (await request<BackendSos[]>("/counselor/sos")).map(toListItem)
  },

  async get(id: ID): Promise<RequestDetail> {
    if (!USE_BACKEND) return mockCounselorApi.getRequest(id)
    return toDetail(await request<BackendSos>(`/counselor/sos/${id}`))
  },

  /** "Đã tiếp nhận": BE khóa dòng, người bấm sau nhận 409 kèm tên người đã nhận. */
  async acknowledge(id: ID): Promise<RequestListItem> {
    if (!USE_BACKEND) return mockCounselorApi.acknowledge(id)
    return toListItem(await request<BackendSos>(`/counselor/sos/${id}/acknowledge`, { method: "POST" }))
  },

  // Các thao tác dưới đây BE chỉ cho người đang phụ trách (403 mã 5010 nếu không phải).

  async logStudentCall(id: ID, body: { result: CallResult; note: string }): Promise<RequestListItem> {
    if (!USE_BACKEND) return mockCounselorApi.logStudentCall(id, body)
    return toListItem(await request<BackendSos>(`/counselor/sos/${id}/calls`, { method: "POST", body }))
  },

  async handoverCandidates(): Promise<{ counselorId: ID; fullName: string }[]> {
    if (!USE_BACKEND) return mockCounselorApi.listCounselors()
    return request("/counselor/sos/handover-candidates")
  },

  async handover(id: ID, body: { toCounselorId: ID; note: string }): Promise<RequestListItem> {
    if (!USE_BACKEND) return mockCounselorApi.handover(id, body)
    return toListItem(await request<BackendSos>(`/counselor/sos/${id}/handover`, { method: "POST", body }))
  },

  /** sendCorrection chỉ có ở mock: BE chưa gửi đính chính cho người liên hệ. */
  async markFalseSos(id: ID, body: { reason: string; sendCorrection: boolean }): Promise<RequestListItem> {
    if (!USE_BACKEND) return mockCounselorApi.markFalseSos(id, body)
    return toListItem(await request<BackendSos>(`/counselor/sos/${id}/false-sos`, { method: "POST", body: { reason: body.reason } }))
  },

  async close(id: ID, body: { resolutionNote: string }): Promise<RequestListItem> {
    if (!USE_BACKEND) return mockCounselorApi.close(id, body)
    return toListItem(await request<BackendSos>(`/counselor/sos/${id}/close`, { method: "POST", body }))
  },
}
