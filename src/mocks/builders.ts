// Ghép bản ghi thô trong db.ts thành view model giống BE trả về.
// Nhờ vậy mock luôn nhất quán: sửa một bản ghi gốc là mọi màn hình đổi theo.

import { isAlertResponseOverdue } from "@/lib/domain/sla"
import type {
  ActorSummary,
  AlertSummary,
  AppointmentListItem,
  AvailabilitySlotView,
  CallLogView,
  ContactView,
  CounselingSessionDetail,
  CounselorSummary,
  CurrentShiftView,
  EmergencyAlertView,
  ID,
  InAppNotification,
  ProfileDetail,
  ProfileListItem,
  RequestDetail,
  RequestListItem,
  StudentDetailForCounselor,
  StudentSummary,
  SubstituteAppointmentView,
  SurveyResult,
  SurveyResultView,
} from "@/types"
import { MOCK_NOW, iso } from "./clock"
import * as db from "./db"

const byId = <T, K extends keyof T>(rows: T[], key: K, id: T[K]): T => {
  const row = rows.find((r) => r[key] === id)
  if (!row) throw new Error(`[mock] Không tìm thấy ${String(key)}=${String(id)}`)
  return row
}

const HOLDS_SLOT: AppointmentListItem["status"][] = ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"]

/** Thông tin bổ sung của SV mà chuyên viên chưa mở. */
const UNREAD_UPDATE_IDS = new Set<ID>([3])

export function counselorSummary(id: ID): CounselorSummary {
  const { counselorId, fullName } = byId(db.counselors, "counselorId", id)
  return { counselorId, fullName }
}

export function studentSummary(id: ID): StudentSummary {
  const s = byId(db.students, "studentId", id)
  return {
    studentId: s.studentId,
    studentCode: s.studentCode,
    fullName: s.fullName,
    faculty: s.faculty,
    phoneNumber: s.phoneNumber,
    isPhoneVerified: s.isPhoneVerified,
  }
}

export function actorSummary(userId: ID): ActorSummary {
  const u = byId(db.users, "userId", userId)
  const displayName =
    db.counselors.find((c) => c.counselorId === userId)?.fullName ??
    db.students.find((s) => s.studentId === userId)?.fullName ??
    db.emergencyContacts.find((c) => c.userId === userId)?.fullName ??
    "Quản trị viên"
  return { userId, displayName, role: u.role }
}

function contactViews(studentId: ID): ContactView[] {
  return db.emergencyContacts
    .filter((c) => c.studentId === studentId && !c.deletedAt)
    .sort((a, b) => a.priority - b.priority)
    .map((c) => ({
      contactId: c.contactId,
      priority: c.priority,
      fullName: c.fullName,
      relationship: c.relationship,
      phoneNumber: c.phoneNumber,
      isVerified: c.isVerified,
      alertPermission: c.alertPermission,
      isEligibleRecipient: c.isVerified && c.alertPermission,
      lastConsentChangeAt:
        db.consentHistory
          .filter((h) => h.contactId === c.contactId)
          .map((h) => h.createdAt)
          .sort()
          .at(-1) ?? null,
    }))
}

export function studentDetail(id: ID): StudentDetailForCounselor {
  return { ...byId(db.students, "studentId", id), contacts: contactViews(id) }
}

function alertView(a: (typeof db.emergencyAlerts)[number]): EmergencyAlertView {
  const c = a.contactId ? byId(db.emergencyContacts, "contactId", a.contactId) : null
  return {
    ...a,
    recipientLabel: c ? `${c.relationship} - ${c.fullName}` : "Đầu mối hỗ trợ của trường",
    contactPriority: c?.priority ?? null,
    authorizedByName: a.authorizedBy ? actorSummary(a.authorizedBy).displayName : null,
    isResponseOverdue: isAlertResponseOverdue(a, MOCK_NOW, db.systemConfig),
  }
}

function summarizeAlerts(alerts: EmergencyAlertView[]): AlertSummary {
  return {
    total: alerts.length,
    delivered: alerts.filter((a) => a.deliveryStatus === "DELIVERED").length,
    failed: alerts.filter((a) => a.deliveryStatus === "FAILED").length,
    blocked: alerts.filter((a) => a.deliveryStatus === "BLOCKED" || a.deliveryStatus === "CANCELLED").length,
    acknowledged: alerts.filter((a) => a.recipientAck).length,
    usedSchoolFallback: alerts.some((a) => a.usedSchoolFallback),
  }
}

function surveyView(r: SurveyResult): SurveyResultView {
  const survey = byId(db.surveys, "surveyId", r.surveyId)
  const band = r.score === null ? null : survey.scoringRules.bands.find((b) => r.score! >= b.min && r.score! <= b.max)
  return {
    resultId: r.resultId,
    surveyId: r.surveyId,
    score: r.score,
    status: r.status,
    createdAt: r.createdAt,
    surveyTitle: survey.title,
    surveyVersion: survey.version,
    bandLabel: band?.label ?? null,
  }
}

function latestSurvey(studentId: ID): SurveyResultView | null {
  const r = db.surveyResults.filter((x) => x.studentId === studentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return r ? surveyView(r) : null
}

// ----------------------------- Sự kiện ------------------------------

export function buildRequestListItem(id: ID): RequestListItem {
  const r = byId(db.supportRequests, "requestId", id)
  const alerts = db.emergencyAlerts.filter((a) => a.requestId === id).map(alertView)
  const calls = db.callLogs.filter((c) => c.requestId === id).sort((a, b) => a.calledAt.localeCompare(b.calledAt))
  return {
    requestId: r.requestId,
    requestCode: r.requestCode,
    source: r.source,
    status: r.status,
    severityLevel: r.severityLevel,
    issueGroup: r.issueGroup,
    descriptionPreview: r.description ? r.description.slice(0, 140) : null,
    student: studentSummary(r.studentId),
    assignedTo: r.assignedTo ? counselorSummary(r.assignedTo) : null,
    profileId: r.profileId,
    isOutOfHours: r.isOutOfHours,
    isFalseSOS: r.isFalseSOS,
    createdAt: r.createdAt,
    acknowledgedAt: r.acknowledgedAt,
    backupNotifiedAt: r.backupNotifiedAt,
    escalatedToSupervisorAt: r.escalatedToSupervisorAt,
    closedAt: r.closedAt,
    updatedAt: r.updatedAt,
    alertSummary: summarizeAlerts(alerts),
    hasStudentCallLog: calls.some((c) => c.targetType === "STUDENT"),
    lastCallResult: calls.at(-1)?.result ?? null,
    unreadStudentUpdates: db.requestUpdates.filter((u) => u.requestId === id && UNREAD_UPDATE_IDS.has(u.updateId)).length,
    internalNoteCount: db.requestActions.filter((a) => a.requestId === id && a.actionType === "INTERNAL_NOTE").length,
  }
}

export function buildRequestDetail(id: ID): RequestDetail {
  const r = byId(db.supportRequests, "requestId", id)
  const profile = r.profileId ? byId(db.supportProfiles, "profileId", r.profileId) : null
  return {
    ...r,
    student: studentDetail(r.studentId),
    assignee: r.assignedTo ? counselorSummary(r.assignedTo) : null,
    severityDecidedByCounselor: r.severityDecidedBy ? counselorSummary(r.severityDecidedBy) : null,
    shift: r.shiftId ? byId(db.dutyShifts, "shiftId", r.shiftId) : null,
    updates: db.requestUpdates
      .filter((u) => u.requestId === id)
      .map((u) => ({ ...u, author: actorSummary(u.createdBy), isUnread: UNREAD_UPDATE_IDS.has(u.updateId) })),
    actions: db.requestActions
      .filter((a) => a.requestId === id)
      .map((a) => ({ ...a, performer: counselorSummary(a.performedBy) })),
    handovers: db.requestHandovers
      .filter((h) => h.requestId === id)
      .map((h) => ({ ...h, from: counselorSummary(h.fromCounselorId), to: counselorSummary(h.toCounselorId) })),
    callLogs: db.callLogs
      .filter((c) => c.requestId === id)
      .map<CallLogView>((c) => {
        const contact = c.contactId ? byId(db.emergencyContacts, "contactId", c.contactId) : null
        return { ...c, caller: counselorSummary(c.calledBy), contactName: contact?.fullName ?? null, contactPriority: contact?.priority ?? null }
      }),
    alerts: db.emergencyAlerts.filter((a) => a.requestId === id).map(alertView),
    latestSurvey: latestSurvey(r.studentId),
    profile: profile && { profileId: profile.profileId, status: profile.status, summary: profile.summary },
  }
}

// ----------------------------- Lịch hẹn -----------------------------

export function buildAppointmentListItem(id: ID, viewerCounselorId: ID = db.ME_COUNSELOR_ID): AppointmentListItem {
  const a = byId(db.appointments, "appointmentId", id)
  const slot = byId(db.availability, "availabilityId", a.availabilityId)
  const session = db.counselingSessions.find((s) => s.appointmentId === id)
  return {
    appointmentId: a.appointmentId,
    status: a.status,
    profileId: a.profileId,
    availabilityId: a.availabilityId,
    rescheduleNote: a.rescheduleNote,
    cancelledReason: a.cancelledReason,
    cancelledAt: a.cancelledAt,
    confirmedAt: a.confirmedAt,
    createdAt: a.createdAt,
    startTime: slot.startTime,
    endTime: slot.endTime,
    student: studentSummary(a.studentId),
    counselor: counselorSummary(a.counselorId),
    substitute: a.substituteCounselorId ? counselorSummary(a.substituteCounselorId) : null,
    isSubstituteForMe: a.substituteCounselorId === viewerCounselorId,
    cancelledByRole: a.cancelledBy ? actorSummary(a.cancelledBy).role : null,
    sessionId: session?.sessionId ?? null,
    needsSessionNote: a.status === "COMPLETED" && !session,
  }
}

/** US17: chỉ dữ liệu cần thiết cho buổi thay, không có ghi chú chuyên môn. */
export function buildSubstituteView(appointmentId: ID): SubstituteAppointmentView {
  const appointment = buildAppointmentListItem(appointmentId)
  const profile = appointment.profileId ? byId(db.supportProfiles, "profileId", appointment.profileId) : null
  const sessionIds = db.counselingSessions.filter((s) => s.profileId === appointment.profileId).map((s) => s.sessionId)
  const lastShared = db.sessionNoteVersions
    .filter((v) => sessionIds.includes(v.sessionId))
    .sort((a, b) => b.editedAt.localeCompare(a.editedAt))[0]
  return {
    appointment,
    profileSummary: profile?.summary ?? null,
    lastSharedInstructions: lastShared?.sharedInstructions ?? null,
    accessLoggedAt: iso(MOCK_NOW),
  }
}

export function buildAvailabilitySlots(counselorId: ID = db.ME_COUNSELOR_ID): AvailabilitySlotView[] {
  return db.availability
    .filter((s) => s.counselorId === counselorId && !s.deletedAt)
    .map((s) => {
      // IsBooked suy ra từ lịch hẹn hiệu lực (BR-02). RESCHEDULE_REQUESTED vẫn giữ suất
      // cho tới khi chuyên viên phản hồi - cần nhóm chốt và cập nhật partial unique ở DB.
      const active = db.appointments.find(
        (a) => a.availabilityId === s.availabilityId && HOLDS_SLOT.includes(a.status),
      )
      return {
        availabilityId: s.availabilityId,
        counselorId: s.counselorId,
        startTime: s.startTime,
        endTime: s.endTime,
        isBooked: Boolean(active),
        appointmentId: active?.appointmentId ?? null,
      }
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
}

export function buildSessionDetail(sessionId: ID): CounselingSessionDetail {
  const s = byId(db.counselingSessions, "sessionId", sessionId)
  const versions = db.sessionNoteVersions
    .filter((v) => v.sessionId === sessionId)
    .sort((a, b) => a.version - b.version)
    .map((v) => ({ ...v, editor: counselorSummary(v.editedBy) }))
  return { ...s, versions, latest: versions[versions.length - 1] }
}

// ----------------------------- Hồ sơ --------------------------------

export function buildProfileListItem(id: ID): ProfileListItem {
  const p = byId(db.supportProfiles, "profileId", id)
  const lastSession = db.counselingSessions
    .filter((s) => s.profileId === id)
    .sort((a, b) => b.sessionTime.localeCompare(a.sessionTime))[0]
  const latestPlan = db.supportPlans.filter((x) => x.profileId === id).sort((a, b) => b.version - a.version)[0]
  return {
    profileId: p.profileId,
    status: p.status,
    receivedDate: p.receivedDate,
    summary: p.summary,
    student: studentSummary(p.studentId),
    assignedCounselor: counselorSummary(p.assignedCounselorId),
    lastSupportAt: lastSession?.sessionTime ?? null,
    nextFollowUpDate: latestPlan?.nextFollowUpDate ?? null,
    openRequestCount: db.supportRequests.filter((r) => r.profileId === id && r.status !== "CLOSED").length,
  }
}

export function buildProfileDetail(id: ID): ProfileDetail {
  const p = byId(db.supportProfiles, "profileId", id)
  return {
    ...p,
    student: studentDetail(p.studentId),
    assignedCounselor: counselorSummary(p.assignedCounselorId),
    assignments: db.profileAssignments
      .filter((a) => a.profileId === id)
      .map((a) => ({ ...a, from: a.fromCounselorId ? counselorSummary(a.fromCounselorId) : null, to: counselorSummary(a.toCounselorId) })),
    plans: db.supportPlans
      .filter((x) => x.profileId === id)
      .sort((a, b) => a.version - b.version)
      .map((x) => ({ ...x, editor: counselorSummary(x.updatedBy) })),
    sessions: db.counselingSessions.filter((s) => s.profileId === id).map((s) => buildSessionDetail(s.sessionId)),
    requests: db.supportRequests.filter((r) => r.profileId === id).map((r) => buildRequestListItem(r.requestId)),
    surveyResults: db.surveyResults.filter((r) => r.studentId === p.studentId).map(surveyView),
  }
}

// ----------------------------- Ca trực & thông báo -------------------

export function buildCurrentShift(viewerCounselorId: ID = db.ME_COUNSELOR_ID): CurrentShiftView {
  const shift = db.dutyShifts.find((s) => Date.parse(s.startTime) <= MOCK_NOW && MOCK_NOW < Date.parse(s.endTime)) ?? null
  return {
    shift,
    primary: shift ? counselorSummary(shift.primaryCounselorId) : null,
    backup: shift ? counselorSummary(shift.backupCounselorId) : null,
    myRole: !shift
      ? "OFF_DUTY"
      : shift.primaryCounselorId === viewerCounselorId
        ? "PRIMARY"
        : shift.backupCounselorId === viewerCounselorId
          ? "BACKUP"
          : "OFF_DUTY",
    isWithinServiceHours: Boolean(shift),
  }
}

const NOTI_COPY: Record<InAppNotification["type"], (code: string | null) => { title: string; body: string }> = {
  SOS_INTERNAL: (code) => ({ title: "SOS mới", body: `Sự kiện ${code} đang chờ tiếp nhận.` }),
  BACKUP_ESCALATION: (code) => ({ title: "Chuyển dự phòng", body: `${code} chưa được tiếp nhận sau 3 phút.` }),
  OVERDUE_ESCALATION: (code) => ({ title: "Sự kiện quá hạn", body: `${code} chưa được tiếp nhận sau 8 phút.` }),
  CONTACT_ALERT: (code) => ({ title: "Cảnh báo người liên hệ", body: `Cảnh báo cho ${code}.` }),
  APPOINTMENT: () => ({ title: "Lịch hẹn", body: "Có lịch hẹn mới hoặc đề nghị đổi lịch." }),
  RECONTACT_REMINDER: (code) => ({ title: "Cần liên hệ lại", body: `${code}: FCM lỗi hoặc người nhận chưa phản hồi.` }),
}

export function buildInAppNotifications(userId: ID = db.ME_COUNSELOR_ID): InAppNotification[] {
  return db.notifications
    .filter((n) => n.recipientUserId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((n, i) => {
      const code = n.requestId ? byId(db.supportRequests, "requestId", n.requestId).requestCode : null
      return {
        ...n,
        ...NOTI_COPY[n.type](code),
        href: n.requestId ? `/tickets/${n.requestId}` : n.type === "APPOINTMENT" ? "/appointments" : null,
        // 2 thông báo mới nhất chưa đọc
        readAt: i < 2 ? null : n.createdAt,
      }
    })
}
