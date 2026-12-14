
import { request, USE_BACKEND } from "./http"
import type {
  CallResult,
  CallTarget,
  CounselorSummary,
  DeliveryStatus,
  ID,
  ISODateTime,
  RecipientType,
  RequestDetail,
  RequestListItem,
  RequestSource,
  RequestStatus,
  SharingBasis,
} from "@/types"
import type { AlertContext, SendAlertRequest } from "@/mocks"

export { USE_BACKEND }

export const COUNSELOR_SOS_QUEUE_QUERY_KEY = ["counselor-sos", "queue"] as const
export const counselorSosDetailQueryKey = (id: ID) => ["counselor-sos", "detail", id] as const
export const COUNSELOR_SOS_HANDOVER_CANDIDATES_QUERY_KEY = ["counselor-sos", "handover-candidates"] as const

interface BackendSosCallLogItem {
  callId: number
  targetType: CallTarget
  result: CallResult
  note: string | null
  calledAt: ISODateTime
  calledByName: string | null
}

interface BackendSosActionItem {
  actionId: number
  actionType: string
  note: string | null
  performedAt: ISODateTime
  performedByName: string | null
}

interface BackendSosAlertItem {
  alertId: number
  recipientType: RecipientType
  contactId: number | null
  recipientLabel: string
  priority: number | null
  sharingBasis: SharingBasis
  usedSchoolFallback: boolean
  deliveryStatus: DeliveryStatus
  sentAt: ISODateTime | null
  recipientAck: ISODateTime | null
  canHelp: boolean | null
}

interface BackendSosUpdateItem {
  updateId: number
  content: string
  createdAt: ISODateTime
}

interface BackendAlertSummary {
  total: number
  delivered: number
  failed: number
  blocked: number
  acknowledged: number
  canHelp: number
  cannotHelp: number
  usedSchoolFallback: boolean
}

interface BackendCounselorSosResponse {
  requestId: number
  requestCode: string
  source?: RequestSource
  status: RequestStatus
  description?: string | null
  studentId: number
  studentCode: string
  studentName: string
  contactPhone: string | null
  latitude: number | null
  longitude: number | null
  triggeredAt: ISODateTime | null
  createdAt: ISODateTime
  backupDueAt: ISODateTime | null
  backupNotifiedAt: ISODateTime | null
  acknowledgedAt: ISODateTime | null
  assignedToId: number | null
  assignedToName: string | null
  assignedToMe: boolean
  overdueDueAt: ISODateTime | null
  escalatedToSupervisorAt: ISODateTime | null
  outOfHours: boolean
  falseSos: boolean
  falseSosReason: string | null
  resolutionNote: string | null
  closedAt: ISODateTime | null
  shiftId?: number | null
  hasMisclickNote?: boolean
  myActiveSosCount?: number
  alertSummary?: BackendAlertSummary | null
  hasStudentCallLog: boolean
  callLogs: BackendSosCallLogItem[] | null
  actions: BackendSosActionItem[] | null
  alerts: BackendSosAlertItem[] | null
  updates: BackendSosUpdateItem[] | null
}

interface BackendAlertContextResponse {
  student: {
    studentId: number
    studentCode: string
    fullName: string
    phoneNumber: string | null
    faculty: string | null
  }
  request: {
    requestId: number
    requestCode: string
    source: RequestSource
    status: RequestStatus
  } | null
  profileId: number | null
  contacts: {
    contactId: number
    priority: 1 | 2
    fullName: string
    relationship: string | null
    phoneNumber: string
    verified: boolean
    alertPermission: boolean
    eligibleRecipient: boolean
  }[]
}

function toListItem(r: BackendCounselorSosResponse): RequestListItem {
  return {
    requestId: r.requestId,
    requestCode: r.requestCode,
    source: r.source ?? "STUDENT_SOS",
    status: r.status,
    severityLevel: "EMERGENCY",
    issueGroup: null,
    descriptionPreview: r.description ?? null,
    student: {
      studentId: r.studentId,
      studentCode: r.studentCode,
      fullName: r.studentName,
      faculty: "",
      phoneNumber: r.contactPhone ?? "",
      isPhoneVerified: Boolean(r.contactPhone),
    },
    assignedTo:
      r.assignedToId !== null
        ? { counselorId: r.assignedToId, fullName: r.assignedToName ?? "Chuyên viên" }
        : null,
    profileId: null,
    isOutOfHours: Boolean(r.outOfHours),
    isFalseSOS: r.falseSos,
    createdAt: r.triggeredAt ?? r.createdAt,
    acknowledgedAt: r.acknowledgedAt,
    backupNotifiedAt: r.backupNotifiedAt,
    escalatedToSupervisorAt: r.escalatedToSupervisorAt,
    closedAt: r.closedAt,
    updatedAt: r.closedAt ?? r.acknowledgedAt ?? r.backupNotifiedAt ?? r.createdAt,
    alertSummary: {
      total: r.alertSummary?.total ?? 0,
      delivered: r.alertSummary?.delivered ?? 0,
      failed: r.alertSummary?.failed ?? 0,
      blocked: r.alertSummary?.blocked ?? 0,
      acknowledged: r.alertSummary?.acknowledged ?? 0,
      canHelp: r.alertSummary?.canHelp ?? 0,
      cannotHelp: r.alertSummary?.cannotHelp ?? 0,
      usedSchoolFallback: Boolean(r.alertSummary?.usedSchoolFallback),
    },
    hasStudentCallLog: r.hasStudentCallLog,
    lastCallResult: r.callLogs?.[0]?.result ?? null,
    hasMisclickNote: Boolean(r.hasMisclickNote),
    unreadStudentUpdates: 0,
    internalNoteCount: 0,
  }
}

function toDetail(r: BackendCounselorSosResponse): RequestDetail {
  const assignee: CounselorSummary | null =
    r.assignedToId !== null
      ? { counselorId: r.assignedToId, fullName: r.assignedToName ?? "Chuyên viên" }
      : null

  return {
    requestId: r.requestId,
    requestCode: r.requestCode,
    idempotencyKey: null,
    profileId: null,
    studentId: r.studentId,
    source: r.source ?? "STUDENT_SOS",
    createdBy: r.studentId,
    assignedTo: r.assignedToId,
    shiftId: r.shiftId ?? null,
    issueGroup: null,
    description: r.description ?? null,
    contactPhone: r.contactPhone,
    latitude: r.latitude,
    longitude: r.longitude,
    isOutOfHours: Boolean(r.outOfHours),
    severityLevel: "EMERGENCY",
    severityDecidedBy: null,
    severityDecidedAt: null,
    status: r.status,
    acknowledgedAt: r.acknowledgedAt,
    backupNotifiedAt: r.backupNotifiedAt,
    escalatedToSupervisorAt: r.escalatedToSupervisorAt,
    verifyResult: null,
    isFalseSOS: r.falseSos,
    falseSOSReason: r.falseSosReason,
    falseSOSMarkedBy: null,
    falseSOSMarkedAt: null,
    resolutionNote: r.resolutionNote,
    closedBy: null,
    closedAt: r.closedAt,
    createdAt: r.triggeredAt ?? r.createdAt,
    updatedAt: r.closedAt ?? r.acknowledgedAt ?? r.backupNotifiedAt ?? r.createdAt,
    deletedAt: null,
    student: {
      studentId: r.studentId,
      studentCode: r.studentCode,
      fullName: r.studentName,
      phoneNumber: r.contactPhone ?? "",
      isPhoneVerified: Boolean(r.contactPhone),
      email: "",
      isEmailVerified: false,
      dateOfBirth: null,
      gender: null,
      university: "",
      faculty: "",
      major: null,
      admissionYear: 0,
      currentAddress: null,
      createdAt: r.createdAt,
      updatedAt: null,
      deletedAt: null,
      contacts: [],
    },
    assignee,
    severityDecidedByCounselor: null,
    shift: null,
    updates: (r.updates ?? []).map((u) => ({
      updateId: u.updateId,
      requestId: r.requestId,
      createdBy: r.studentId,
      content: u.content,
      createdAt: u.createdAt,
      author: {
        userId: r.studentId,
        displayName: r.studentName,
        role: "STUDENT",
      },
    })),
    actions: (r.actions ?? []).map((a) => ({
      actionId: a.actionId,
      requestId: r.requestId,
      actionType: a.actionType,
      note: a.note,
      performedBy: 0,
      performedAt: a.performedAt,
      performer: {
        counselorId: 0,
        fullName: a.performedByName ?? "Chuyên viên",
      },
    })),
    handovers: [],
    callLogs: (r.callLogs ?? []).map((l) => ({
      callId: l.callId,
      requestId: r.requestId,
      targetType: l.targetType,
      contactId: null,
      calledBy: 0,
      calledAt: l.calledAt,
      result: l.result,
      note: l.note,
      caller: {
        counselorId: 0,
        fullName: l.calledByName ?? "Chuyên viên",
      },
      contactName: null,
      contactPriority: null,
    })),
    alerts: (r.alerts ?? []).map((a) => ({
      alertId: a.alertId,
      requestId: r.requestId,
      recipientType: a.recipientType,
      contactId: a.contactId,
      alternateRecipientReason: null,
      sharingBasis: a.sharingBasis,
      usedSchoolFallback: a.usedSchoolFallback,
      exceptionReason: null,
      exceptionBasis: null,
      exceptionScope: null,
      authorizedBy: null,
      authorizedAt: null,
      deliveryStatus: a.deliveryStatus,
      sentAt: a.sentAt,
      expiresAt: null,
      recipientAck: a.recipientAck,
      canHelp: a.canHelp,
      recipientLabel: a.recipientLabel,
      contactPriority: a.priority,
      authorizedByName: null,
      isResponseOverdue: false,
      createdBy: 0,
      createdAt: a.sentAt ?? r.createdAt,
      updatedAt: null,
      deletedAt: null,
    })),
    latestSurvey: null,
    profile: null,
  }
}

export const counselorSosApi = {
  async getQueue(): Promise<{ items: RequestListItem[] }> {
    const list = await request<BackendCounselorSosResponse[]>("/counselor/sos?includeClosed=true")
    return { items: list.map(toListItem) }
  },

  async getDetail(id: ID, audit = true): Promise<RequestDetail> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}?audit=${audit}`)
    return toDetail(res)
  },

  async acknowledge(id: ID): Promise<{ listItem: RequestListItem; detail: RequestDetail }> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}/acknowledge`, {
      method: "POST",
    })
    return { listItem: toListItem(res), detail: toDetail(res) }
  },

  async handoverCandidates(): Promise<Array<CounselorSummary & { specialization?: string | null }>> {
    return request<Array<CounselorSummary & { specialization?: string | null }>>("/counselor/sos/handover-candidates")
  },

  async logStudentCall(id: ID, body: { result: CallResult; note?: string }): Promise<{ listItem: RequestListItem; detail: RequestDetail }> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}/calls`, {
      method: "POST",
      body: { result: body.result, note: body.note?.trim() || null },
    })
    return { listItem: toListItem(res), detail: toDetail(res) }
  },

  async handover(id: ID, body: { toCounselorId: number; note: string }): Promise<{ listItem: RequestListItem; detail: RequestDetail }> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}/handover`, {
      method: "POST",
      body,
    })
    return { listItem: toListItem(res), detail: toDetail(res) }
  },

  async markFalseSos(id: ID, body: { reason: string }): Promise<{ listItem: RequestListItem; detail: RequestDetail }> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}/false-sos`, {
      method: "POST",
      body,
    })
    return { listItem: toListItem(res), detail: toDetail(res) }
  },

  async close(id: ID, body: { resolutionNote: string }): Promise<{ listItem: RequestListItem; detail: RequestDetail }> {
    const res = await request<BackendCounselorSosResponse>(`/counselor/sos/${id}/close`, {
      method: "POST",
      body,
    })
    return { listItem: toListItem(res), detail: toDetail(res) }
  },

  async getAlertContext(studentId: ID, requestId: ID | null): Promise<AlertContext> {
    const q = new URLSearchParams({ studentId: String(studentId) })
    if (requestId !== null) q.set("requestId", String(requestId))
    const res = await request<BackendAlertContextResponse>(`/counselor/alerts/context?${q.toString()}`)
    return {
      student: {
        studentId: res.student.studentId,
        studentCode: res.student.studentCode,
        fullName: res.student.fullName,
        phoneNumber: res.student.phoneNumber ?? "",
        isPhoneVerified: Boolean(res.student.phoneNumber),
        email: "",
        isEmailVerified: false,
        dateOfBirth: null,
        gender: null,
        university: "",
        faculty: res.student.faculty ?? "",
        major: null,
        admissionYear: 0,
        currentAddress: null,
        createdAt: new Date().toISOString(),
        updatedAt: null,
        deletedAt: null,
        contacts: res.contacts.map((c) => ({
          contactId: c.contactId,
          priority: c.priority,
          fullName: c.fullName,
          relationship: c.relationship,
          phoneNumber: c.phoneNumber,
          isVerified: c.verified,
          alertPermission: c.alertPermission,
          isEligibleRecipient: c.eligibleRecipient,
          lastConsentChangeAt: null,
        })),
      },
      request: res.request
        ? {
            requestId: res.request.requestId,
            requestCode: res.request.requestCode,
            source: res.request.source,
            status: res.request.status,
          }
        : null,
      profile: res.profileId ? { profileId: res.profileId, summary: null } : null,
    }
  },

  async sendAlert(body: SendAlertRequest): Promise<{ requestId: ID }> {
    return request<{ requestId: ID }>("/counselor/alerts", {
      method: "POST",
      body,
    })
  },
}
