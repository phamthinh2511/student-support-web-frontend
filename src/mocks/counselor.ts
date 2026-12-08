// =====================================================================
// Mock API phía chuyên viên. Giống mockAdminApi: ghi thẳng vào mảng trong
// ./db rồi dựng lại view model bằng ./builders, nên mọi màn hình thấy cùng
// một trạng thái trong phiên dev. Thao tác nhạy cảm ghi thêm System_Logs.
// =====================================================================

import { getCloseBlockers } from "@/lib/domain/sla"
import type {
  ActiveProfileReportRow,
  ActiveProfilesReport,
  AppointmentListItem,
  AppointmentStatus,
  AppointmentsReport,
  CallResult,
  CounselingSessionDetail,
  CounselorSummary,
  DutyShift,
  EmergencyAlertsReport,
  ID,
  ISODate,
  OpenEmergencyEvent,
  ProfileDetail,
  ProfileListItem,
  ReportQuery,
  ReportResponse,
  RequestActionType,
  RequestDetail,
  RequestListItem,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  StudentDetailForCounselor,
  SupportDemandReport,
  SupportProfile,
  SurveyResultStatus,
} from "@/types"
import {
  buildAppointmentListItem,
  buildProfileDetail,
  buildProfileListItem,
  buildRequestDetail,
  buildRequestListItem,
  buildSessionDetail,
  counselorSummary,
  studentDetail,
} from "./builders"
import { dateOnly } from "./clock"
import * as db from "./db"
import { delay, fail } from "./http"

const ME = db.ME_COUNSELOR_ID
const nowISO = () => new Date().toISOString()

function writeLog(action: string, targetEntity: string | null, targetEntityId: ID | null) {
  db.systemLogs.push({
    logId: db.systemLogs.length + 1,
    userId: ME,
    action,
    targetEntity,
    targetEntityId,
    result: "SUCCESS",
    ipAddress: "10.0.12.34",
    createdAt: nowISO(),
  })
}

function addAction(requestId: ID, actionType: RequestActionType, note: string | null) {
  db.requestActions.push({
    actionId: db.requestActions.length + 1,
    requestId,
    actionType,
    note,
    performedBy: ME,
    performedAt: nowISO(),
  })
}

const findRequest = (id: ID) => db.supportRequests.find((r) => r.requestId === id && !r.deletedAt)
const findAppointment = (id: ID) => db.appointments.find((a) => a.appointmentId === id && !a.deletedAt)
const notFound = (what: string) => fail({ code: "NOT_FOUND", message: `Không tìm thấy ${what}.` })

/** Lịch vắng mặt chuyên viên đã gọi lại (chưa có cột trong DB; BE sẽ ghi Request_Actions). */
const recontactedAppointments = new Set<ID>()

/** Lịch thuộc về tôi hoặc tôi dạy thay (US17). */
const isMyAppointment = (a: (typeof db.appointments)[number]) => a.counselorId === ME || a.substituteCounselorId === ME

// ----------------------------- Kiểu trả về riêng ---------------------

export interface SupportRequestRow extends RequestListItem {
  /** Phiếu khảo sát gần nhất của sinh viên; null khi chưa làm. */
  surveyStatus: SurveyResultStatus | null
}

export interface WeekSlotView {
  availabilityId: ID
  startTime: string
  endTime: string
  location?: string | null
  /** Lịch hẹn đang giữ suất (PENDING/CONFIRMED/RESCHEDULE_REQUESTED). */
  booking: { appointmentId: ID; status: AppointmentStatus; studentName: string } | null
}

export interface MyDutyShiftView extends Pick<DutyShift, "shiftId" | "shiftDate" | "startTime" | "endTime"> {
  role: "PRIMARY" | "BACKUP"
}

export interface MyProfileListItem extends ProfileListItem {
  /** Có buổi vắng mặt chưa gọi lại (FR-22). */
  needsRecontact: boolean
}

export interface MyProfileDetail extends ProfileDetail {
  appointments: AppointmentListItem[]
  latestPlan: ProfileDetail["plans"][number] | null
}

export interface SessionWorkspace {
  appointment: AppointmentListItem
  session: CounselingSessionDetail | null
  /** Người đang đăng nhập được sửa ghi chú buổi này không (FR-25). */
  canEdit: boolean
  latestPlan: string | null
}

export interface AlertContext {
  student: StudentDetailForCounselor
  profile: Pick<SupportProfile, "profileId" | "summary"> | null
  request: Pick<RequestDetail, "requestId" | "requestCode" | "source" | "status"> | null
}

export interface SaveSessionRequest {
  sessionStart: string
  sessionEnd: string
  content: string
  assessment: string
  sharedInstructions: string
  followUpPlan: string
  nextAppointmentDate: ISODate | null
}

export interface SendAlertRequest {
  studentId: ID
  profileId: ID | null
  requestId: ID | null
  reason: string
  contactIds: ID[]
  includeSchool: boolean
  alternateReason: string
}

// ----------------------------- API ----------------------------------

export const mockCounselorApi = {
  listCounselors(): Promise<CounselorSummary[]> {
    return delay(db.counselors.map((c) => counselorSummary(c.counselorId)))
  },

  // ----------------------------- Sự kiện ----------------------------

  getRequest(id: ID): Promise<RequestDetail> {
    return findRequest(id) ? delay(buildRequestDetail(id), 200) : notFound("sự kiện")
  },

  /** Yêu cầu hỗ trợ thường (không phải SOS) - màn phân loại. */
  listSupportRequests(): Promise<SupportRequestRow[]> {
    const items = db.supportRequests
      .filter((r) => r.source === "NORMAL" && !r.deletedAt)
      .map((r) => ({ ...buildRequestListItem(r.requestId), surveyStatus: buildRequestDetail(r.requestId).latestSurvey?.status ?? null }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return delay(items)
  },

  acknowledge(id: ID): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("sự kiện")
    if (r.acknowledgedAt) {
      const who = r.assignedTo ? counselorSummary(r.assignedTo).fullName : "người khác"
      return fail({ code: "ALREADY_ACKNOWLEDGED", message: `Sự kiện đã được ${who} tiếp nhận.` })
    }
    r.acknowledgedAt = nowISO()
    r.assignedTo = ME
    r.status = "ACKNOWLEDGED"
    r.updatedAt = r.acknowledgedAt
    addAction(id, "ACKNOWLEDGED", null)
    return delay(buildRequestListItem(id))
  },

  /** FR-54: ghi cuộc gọi tới sinh viên. Bắt máy -> đang xử lý; không liên lạc được -> cần liên hệ lại. */
  logStudentCall(id: ID, input: { result: CallResult; note: string }): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("sự kiện")
    if (r.assignedTo !== ME) return fail({ code: "FORBIDDEN", message: "Bấm “Đã tiếp nhận” trước khi ghi kết quả gọi." })
    const at = nowISO()
    db.callLogs.push({
      callId: db.callLogs.length + 1,
      requestId: id,
      targetType: "STUDENT",
      contactId: null,
      calledBy: ME,
      calledAt: at,
      result: input.result,
      note: input.note.trim() || null,
    })
    if (r.status !== "CLOSED") r.status = input.result === "ANSWERED" ? "IN_PROGRESS" : "NEED_RECONTACT"
    r.updatedAt = at
    addAction(id, "CALL_LOGGED", input.note.trim() || null)
    return delay(buildRequestListItem(id))
  },

  /** FR-42: bàn giao ca cho chuyên viên khác. */
  handover(id: ID, input: { toCounselorId: ID; note: string }): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("sự kiện")
    if (!input.note.trim()) {
      return fail({ code: "VALIDATION_ERROR", message: "Ghi rõ tình trạng hiện tại cho người nhận ca.", fieldErrors: { note: ["Nhập nội dung bàn giao."] } })
    }
    if (input.toCounselorId === ME) return fail({ code: "VALIDATION_ERROR", message: "Chọn chuyên viên khác để bàn giao." })
    db.requestHandovers.push({
      handoverId: db.requestHandovers.length + 1,
      requestId: id,
      fromCounselorId: ME,
      toCounselorId: input.toCounselorId,
      note: input.note.trim(),
      handoverAt: nowISO(),
    })
    r.assignedTo = input.toCounselorId
    r.updatedAt = nowISO()
    addAction(id, "HANDOVER", input.note.trim())
    return delay(buildRequestListItem(id))
  },

  /** FR-40: đánh dấu bấm nhầm; vẫn cần ghi kết quả và đóng như thường. */
  markFalseSos(id: ID, input: { reason: string; sendCorrection: boolean }): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("sự kiện")
    if (!input.reason.trim()) {
      return fail({ code: "VALIDATION_ERROR", message: "Nhập lý do xác định là bấm nhầm.", fieldErrors: { reason: ["Nhập lý do."] } })
    }
    r.isFalseSOS = true
    r.falseSOSReason = input.reason.trim()
    r.falseSOSMarkedBy = ME
    r.falseSOSMarkedAt = nowISO()
    r.updatedAt = r.falseSOSMarkedAt
    addAction(id, "FALSE_SOS_MARKED", input.reason.trim())
    if (input.sendCorrection) addAction(id, "CORRECTION_SENT", "Đã gửi đính chính tới người nhận cảnh báo.")
    return delay(buildRequestListItem(id))
  },

  close(id: ID, input: { resolutionNote: string }): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("sự kiện")
    const blockers = getCloseBlockers(buildRequestDetail(id), input, ME)
    if (blockers.length) {
      return fail({ code: "CLOSE_PRECONDITION_FAILED", message: "Chưa đủ điều kiện kết thúc sự kiện.", details: { blockers } })
    }
    r.status = "CLOSED"
    r.resolutionNote = input.resolutionNote.trim()
    r.closedBy = ME
    r.closedAt = nowISO()
    r.updatedAt = r.closedAt
    addAction(id, "CLOSED", null)
    return delay(buildRequestListItem(id))
  },

  /** FR-15, FR-16: chọn mức xử lý và chuyên viên phụ trách. Điểm khảo sát không tự quyết định (BR-03). */
  classify(id: ID, input: { severityLevel: SeverityLevel; counselorId: ID }): Promise<RequestListItem> {
    const r = findRequest(id)
    if (!r) return notFound("yêu cầu")
    if (r.status === "CLOSED") return fail({ code: "VALIDATION_ERROR", message: "Yêu cầu đã kết thúc." })
    const at = nowISO()
    if (r.severityLevel !== input.severityLevel) {
      r.severityLevel = input.severityLevel
      r.severityDecidedBy = ME
      r.severityDecidedAt = at
      addAction(id, "SEVERITY_SET", null)
    }
    if (!r.acknowledgedAt) {
      r.acknowledgedAt = at
      r.status = "ACKNOWLEDGED"
    }
    if (r.assignedTo !== input.counselorId) {
      if (r.assignedTo) addAction(id, "TRANSFERRED", `Chuyển cho ${counselorSummary(input.counselorId).fullName}.`)
      r.assignedTo = input.counselorId
    }
    r.updatedAt = at
    return delay(buildRequestListItem(id))
  },

  // ----------------------------- Lịch làm việc ----------------------

  listWeek(from: ISODate, to: ISODate): Promise<{ slots: WeekSlotView[]; shifts: MyDutyShiftView[] }> {
    const inRange = (iso: string) => {
      const d = dateOnly(iso)
      return d >= from && d <= to
    }
    const slots = db.availability
      .filter((s) => s.counselorId === ME && !s.deletedAt && inRange(s.startTime))
      .map<WeekSlotView>((s) => {
        const a = db.appointments.find(
          (x) => x.availabilityId === s.availabilityId && !x.deletedAt && ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"].includes(x.status),
        )
        const student = a && db.students.find((st) => st.studentId === a.studentId)
        return {
          availabilityId: s.availabilityId,
          startTime: s.startTime,
          endTime: s.endTime,
          booking: a ? { appointmentId: a.appointmentId, status: a.status, studentName: student?.fullName ?? "Sinh viên" } : null,
        }
      })
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
    const shifts = db.dutyShifts
      .filter((s) => s.shiftDate >= from && s.shiftDate <= to && (s.primaryCounselorId === ME || s.backupCounselorId === ME))
      .map<MyDutyShiftView>((s) => ({
        shiftId: s.shiftId,
        shiftDate: s.shiftDate,
        startTime: s.startTime,
        endTime: s.endTime,
        role: s.primaryCounselorId === ME ? "PRIMARY" : "BACKUP",
      }))
    return delay({ slots, shifts })
  },

  /** FR-17: BE chia khoảng thành các suất theo thời lượng buổi. */
  createAvailability(input: { startTime: string; endTime: string }): Promise<{ created: number }> {
    const minutes = db.systemConfig.sessionDurationMinutes
    const start = Date.parse(input.startTime)
    const end = Date.parse(input.endTime)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      return fail({ code: "VALIDATION_ERROR", message: "Giờ kết thúc phải sau giờ bắt đầu.", fieldErrors: { to: ["Giờ kết thúc phải sau giờ bắt đầu."] } })
    }
    if (start < Date.now()) {
      return fail({ code: "VALIDATION_ERROR", message: "Không thể mở khung giờ trong quá khứ.", fieldErrors: { date: ["Chọn ngày giờ từ bây giờ trở đi."] } })
    }
    const count = Math.floor((end - start) / (minutes * 60_000))
    if (count < 1) {
      return fail({ code: "VALIDATION_ERROR", message: `Khung giờ phải dài ít nhất ${minutes} phút.`, fieldErrors: { to: [`Ít nhất ${minutes} phút.`] } })
    }
    const lastEnd = start + count * minutes * 60_000
    const clash = db.availability.find(
      (s) => s.counselorId === ME && !s.deletedAt && Date.parse(s.startTime) < lastEnd && start < Date.parse(s.endTime),
    )
    if (clash) {
      return fail({ code: "SLOT_CONFLICT", message: "Khung giờ trùng với suất đã mở. Chọn giờ khác hoặc xóa suất cũ trước." })
    }
    let nextId = Math.max(0, ...db.availability.map((s) => s.availabilityId)) + 1
    const now = nowISO()
    for (let i = 0; i < count; i++) {
      const s = start + i * minutes * 60_000
      db.availability.push({
        availabilityId: nextId++,
        counselorId: ME,
        startTime: new Date(s).toISOString(),
        endTime: new Date(s + minutes * 60_000).toISOString(),
        createdAt: now,
        updatedAt: null,
        deletedAt: null,
      })
    }
    return delay({ created: count })
  },

  /** BR-02: suất đã có lịch hẹn hiệu lực thì không xóa được. */
  deleteAvailability(id: ID): Promise<{ availabilityId: ID }> {
    const slot = db.availability.find((s) => s.availabilityId === id && s.counselorId === ME && !s.deletedAt)
    if (!slot) return notFound("khung giờ")
    const held = db.appointments.some(
      (a) => a.availabilityId === id && !a.deletedAt && ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"].includes(a.status),
    )
    if (held) return fail({ code: "SLOT_CONFLICT", message: "Suất này đã có lịch hẹn hiệu lực. Hủy lịch hẹn trước để mở lại suất." })
    slot.deletedAt = nowISO()
    return delay({ availabilityId: id })
  },

  // ----------------------------- Lịch hẹn ---------------------------

  listAppointments(): Promise<(AppointmentListItem & { recontacted: boolean })[]> {
    const items = db.appointments
      .filter((a) => isMyAppointment(a) && !a.deletedAt)
      .map((a) => ({ ...buildAppointmentListItem(a.appointmentId), recontacted: recontactedAppointments.has(a.appointmentId) }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
    return delay(items)
  },

  confirmAppointment(id: ID): Promise<AppointmentListItem> {
    const a = findAppointment(id)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    if (a.status !== "PENDING") return fail({ code: "VALIDATION_ERROR", message: "Lịch hẹn không còn ở trạng thái chờ xác nhận." })
    a.status = "CONFIRMED"
    a.confirmedBy = ME
    a.confirmedAt = nowISO()
    a.updatedAt = a.confirmedAt
    return delay(buildAppointmentListItem(id))
  },

  /** Từ chối lịch chờ xác nhận hoặc hủy để SV đặt lại; suất được mở lại. */
  cancelAppointment(id: ID, reason: string): Promise<AppointmentListItem> {
    const a = findAppointment(id)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    if (!reason.trim()) {
      return fail({ code: "VALIDATION_ERROR", message: "Nhập lý do để sinh viên biết.", fieldErrors: { reason: ["Nhập lý do."] } })
    }
    a.status = "CANCELLED"
    a.cancelledBy = ME
    a.cancelledAt = nowISO()
    a.cancelledReason = reason.trim()
    a.updatedAt = a.cancelledAt
    return delay(buildAppointmentListItem(id))
  },

  /** FR-21: giữ lịch cũ khi không đổi được. */
  keepAppointment(id: ID): Promise<AppointmentListItem> {
    const a = findAppointment(id)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    a.status = "CONFIRMED"
    a.rescheduleNote = null
    a.updatedAt = nowISO()
    return delay(buildAppointmentListItem(id))
  },

  /** FR-22: vắng mặt -> danh sách cần liên hệ lại, KHÔNG tạo sự kiện khẩn cấp (BR-09). */
  markNoShow(id: ID): Promise<AppointmentListItem> {
    const a = findAppointment(id)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    a.status = "NO_SHOW"
    a.updatedAt = nowISO()
    return delay(buildAppointmentListItem(id))
  },

  markRecontacted(id: ID): Promise<{ appointmentId: ID }> {
    recontactedAppointments.add(id)
    return delay({ appointmentId: id })
  },

  // ----------------------------- Phiên tham vấn ---------------------

  getSessionWorkspace(appointmentId: ID): Promise<SessionWorkspace> {
    const a = findAppointment(appointmentId)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    const session = db.counselingSessions.find((s) => s.appointmentId === appointmentId)
    const plan = a.profileId
      ? db.supportPlans.filter((p) => p.profileId === a.profileId).sort((x, y) => y.version - x.version)[0]
      : undefined
    return delay({
      appointment: buildAppointmentListItem(appointmentId),
      session: session ? buildSessionDetail(session.sessionId) : null,
      canEdit: !session || session.createdBy === ME,
      latestPlan: plan?.plan ?? null,
    })
  },

  /** FR-23, FR-25: lần đầu tạo phiên, các lần sau thêm phiên bản mới (không ghi đè). */
  saveSession(appointmentId: ID, input: SaveSessionRequest): Promise<SessionWorkspace> {
    const a = findAppointment(appointmentId)
    if (!a || !isMyAppointment(a)) return notFound("lịch hẹn")
    const fieldErrors: Record<string, string[]> = {}
    if (!input.content.trim()) fieldErrors.content = ["Ghi lại các vấn đề chính đã trao đổi."]
    if (input.sessionEnd <= input.sessionStart) fieldErrors.sessionEnd = ["Giờ kết thúc phải sau giờ bắt đầu."]
    if (Object.keys(fieldErrors).length) return fail({ code: "VALIDATION_ERROR", message: "Kiểm tra lại các trường được đánh dấu.", fieldErrors })

    let session = db.counselingSessions.find((s) => s.appointmentId === appointmentId)
    if (session && session.createdBy !== ME) {
      return fail({ code: "FORBIDDEN", message: "Chỉ người thực hiện buổi được sửa ghi chú của buổi đó." })
    }
    const at = nowISO()
    const profileId = a.profileId ?? ensureProfile(a.studentId)
    if (!a.profileId) a.profileId = profileId
    if (!session) {
      session = {
        sessionId: Math.max(0, ...db.counselingSessions.map((s) => s.sessionId)) + 1,
        appointmentId,
        profileId,
        sessionTime: input.sessionStart,
        createdBy: ME,
        createdAt: at,
      }
      db.counselingSessions.push(session)
    }
    const sessionId = session.sessionId
    const version = db.sessionNoteVersions.filter((v) => v.sessionId === sessionId).length + 1
    db.sessionNoteVersions.push({
      versionId: Math.max(0, ...db.sessionNoteVersions.map((v) => v.versionId)) + 1,
      sessionId,
      version,
      content: input.content.trim(),
      assessment: input.assessment.trim() || null,
      sharedInstructions: input.sharedInstructions.trim() || null,
      nextAppointmentDate: input.nextAppointmentDate ? new Date(`${input.nextAppointmentDate}T09:00:00`).toISOString() : null,
      editedBy: ME,
      editedAt: at,
    })
    if (input.followUpPlan.trim() || input.nextAppointmentDate) {
      const plans = db.supportPlans.filter((p) => p.profileId === profileId)
      db.supportPlans.push({
        planId: Math.max(0, ...db.supportPlans.map((p) => p.planId)) + 1,
        profileId,
        version: plans.length + 1,
        plan: input.followUpPlan.trim() || plans.sort((x, y) => y.version - x.version)[0]?.plan || null,
        nextFollowUpDate: input.nextAppointmentDate,
        referralResult: null,
        updatedBy: ME,
        updatedAt: at,
      })
    }
    if (a.status === "CONFIRMED") a.status = "COMPLETED"
    a.updatedAt = at
    writeLog("UPDATE_SESSION_NOTE", "CounselingSession", sessionId)
    return mockCounselorApi.getSessionWorkspace(appointmentId)
  },

  // ----------------------------- Hồ sơ ------------------------------

  /** FR-50: chỉ hồ sơ mình phụ trách. */
  listProfiles(): Promise<MyProfileListItem[]> {
    const items = db.supportProfiles
      .filter((p) => p.assignedCounselorId === ME)
      .map((p) => ({ ...buildProfileListItem(p.profileId), needsRecontact: hasPendingRecontact(p.profileId) }))
      .sort(
        (a, b) =>
          Number(a.status === "CLOSED") - Number(b.status === "CLOSED") ||
          Number(b.needsRecontact) - Number(a.needsRecontact) ||
          (a.nextFollowUpDate ?? "9999").localeCompare(b.nextFollowUpDate ?? "9999"),
      )
    return delay(items)
  },

  getProfile(id: ID): Promise<MyProfileDetail> {
    const p = db.supportProfiles.find((x) => x.profileId === id)
    if (!p) return notFound("hồ sơ")
    if (p.assignedCounselorId !== ME) {
      db.systemLogs.push({ logId: db.systemLogs.length + 1, userId: ME, action: "VIEW_PROFILE", targetEntity: "SupportProfile", targetEntityId: id, result: "DENIED", ipAddress: "10.0.12.34", createdAt: nowISO() })
      return fail({ code: "FORBIDDEN", message: "Bạn không phụ trách hồ sơ này." })
    }
    writeLog("VIEW_PROFILE", "SupportProfile", id)
    const detail = buildProfileDetail(id)
    return delay({
      ...detail,
      appointments: db.appointments
        .filter((a) => a.profileId === id && !a.deletedAt)
        .map((a) => buildAppointmentListItem(a.appointmentId))
        .sort((a, b) => b.startTime.localeCompare(a.startTime)),
      latestPlan: detail.plans.at(-1) ?? null,
    })
  },

  // ----------------------------- Cảnh báo khẩn ----------------------

  getAlertContext(studentId: ID, requestId: ID | null): Promise<AlertContext> {
    if (!db.students.some((s) => s.studentId === studentId)) return notFound("sinh viên")
    const profile = db.supportProfiles.find((p) => p.studentId === studentId && p.status === "IN_PROGRESS")
    const r = requestId ? findRequest(requestId) : undefined
    return delay({
      student: studentDetail(studentId),
      profile: profile ? { profileId: profile.profileId, summary: profile.summary } : null,
      request: r && r.studentId === studentId ? { requestId: r.requestId, requestCode: r.requestCode, source: r.source, status: r.status } : null,
    })
  },

  /**
   * FR-28, FR-32, FR-33: chuyên viên chỉ gửi theo chấp thuận (CONSENT).
   * Không có requestId thì tạo sự kiện "Chuyên viên khởi tạo" mới.
   */
  sendAlert(input: SendAlertRequest): Promise<RequestListItem> {
    const student = studentDetail(input.studentId)
    const fieldErrors: Record<string, string[]> = {}
    if (!input.reason.trim()) fieldErrors.reason = ["Ghi lý do cần phối hợp khẩn lúc này."]
    if (!input.contactIds.length && !input.includeSchool) fieldErrors.recipients = ["Chọn ít nhất một người nhận."]
    const ineligible = input.contactIds.filter((id) => !student.contacts.find((c) => c.contactId === id)?.isEligibleRecipient)
    if (ineligible.length) {
      return fail({ code: "CONSENT_REVOKED", message: "Người nhận đã chọn chưa xác minh hoặc không còn quyền nhận cảnh báo. Tải lại trang để cập nhật." })
    }
    const primary = student.contacts.find((c) => c.priority === 1 && c.isEligibleRecipient)
    const needsAlternateReason = input.includeSchool || (primary !== undefined && !input.contactIds.includes(primary.contactId))
    if (needsAlternateReason && !input.alternateReason.trim()) {
      fieldErrors.alternateReason = ["Ghi lý do không chọn người liên hệ chính."]
    }
    if (Object.keys(fieldErrors).length) return fail({ code: "VALIDATION_ERROR", message: "Kiểm tra lại các trường được đánh dấu.", fieldErrors })

    const at = nowISO()
    let request = input.requestId ? findRequest(input.requestId) : undefined
    if (!request) {
      const requestId = Math.max(...db.supportRequests.map((r) => r.requestId)) + 1
      request = {
        requestId,
        requestCode: `SOS-${dateOnly(at).replaceAll("-", "")}-${String(requestId).padStart(4, "0")}`,
        idempotencyKey: null,
        studentId: input.studentId,
        profileId: input.profileId ?? db.supportProfiles.find((p) => p.studentId === input.studentId && p.status === "IN_PROGRESS")?.profileId ?? null,
        createdBy: ME,
        assignedTo: ME,
        shiftId: db.dutyShifts.find((s) => s.startTime <= at && at < s.endTime)?.shiftId ?? null,
        source: "COUNSELOR_INITIATED",
        status: "IN_PROGRESS",
        issueGroup: null,
        description: input.reason.trim(),
        contactPhone: null,
        isOutOfHours: false,
        severityLevel: "EMERGENCY",
        severityDecidedBy: ME,
        severityDecidedAt: at,
        acknowledgedAt: at,
        backupNotifiedAt: null,
        escalatedToSupervisorAt: null,
        verifyResult: null,
        isFalseSOS: false,
        falseSOSReason: null,
        falseSOSMarkedBy: null,
        falseSOSMarkedAt: null,
        resolutionNote: null,
        closedBy: null,
        closedAt: null,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
      }
      db.supportRequests.push(request)
      addAction(requestId, "SEVERITY_SET", input.reason.trim())
    }
    const requestId = request.requestId
    const base = {
      requestId,
      sharingBasis: "CONSENT" as const,
      usedSchoolFallback: false,
      exceptionReason: null,
      exceptionBasis: null,
      exceptionScope: null,
      authorizedBy: null,
      authorizedAt: null,
      sentAt: at,
      expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      recipientAck: null,
      canHelp: null,
      createdBy: ME,
      createdAt: at,
      updatedAt: null,
      deletedAt: null,
      deliveryStatus: "DELIVERED" as const,
    }
    let alertId = Math.max(...db.emergencyAlerts.map((a) => a.alertId))
    for (const contactId of input.contactIds) {
      const isPrimary = contactId === primary?.contactId
      db.emergencyAlerts.push({
        ...base,
        alertId: ++alertId,
        recipientType: "CONTACT",
        contactId,
        alternateRecipientReason: isPrimary || !needsAlternateReason ? null : input.alternateReason.trim(),
      })
      writeLog("SEND_ALERT", "EmergencyAlert", alertId)
    }
    if (input.includeSchool) {
      db.emergencyAlerts.push({
        ...base,
        alertId: ++alertId,
        recipientType: "SCHOOL_FOCAL_POINT",
        contactId: null,
        alternateRecipientReason: input.alternateReason.trim(),
      })
      writeLog("SEND_ALERT", "EmergencyAlert", alertId)
    }
    addAction(requestId, "ALERT_CREATED", needsAlternateReason ? input.alternateReason.trim() : null)
    request.updatedAt = at
    return delay(buildRequestListItem(requestId), 500)
  },

  // ----------------------------- Báo cáo ----------------------------

  report(q: ReportQuery): Promise<ReportResponse> {
    if (!q.periodFrom || !q.periodTo || q.periodTo < q.periodFrom) {
      return fail({ code: "VALIDATION_ERROR", message: "Chọn khoảng thời gian hợp lệ: “Đến ngày” không trước “Từ ngày”." })
    }
    const inPeriod = (iso: string) => {
      const d = dateOnly(iso)
      return d >= q.periodFrom && d <= q.periodTo
    }
    const threshold = db.systemConfig.minAggregationThreshold
    const requests = db.supportRequests.filter((r) => !r.deletedAt && inPeriod(r.createdAt))

    switch (q.reportType) {
      case "EMERGENCY_ALERTS": {
        const emergency = requests.filter((r) => r.source === "STUDENT_SOS" || r.source === "COUNSELOR_INITIATED")
        const ids = new Set(emergency.map((r) => r.requestId))
        const alerts = db.emergencyAlerts.filter((a) => !a.deletedAt && ids.has(a.requestId))
        const openStatuses: RequestStatus[] = ["PENDING", "OVERDUE", "NEED_RECONTACT"]
        const openEvents: OpenEmergencyEvent[] = db.supportRequests
          .filter(
            (r) =>
              !r.deletedAt &&
              (r.source === "STUDENT_SOS" || r.source === "COUNSELOR_INITIATED") &&
              !r.isFalseSOS &&
              openStatuses.includes(r.status) &&
              dateOnly(r.createdAt) <= q.periodTo,
          )
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map((r) => ({
            requestId: r.requestId,
            requestCode: r.requestCode,
            source: r.source,
            status: r.status,
            createdAt: r.createdAt,
            assignedCounselor: r.assignedTo ? counselorSummary(r.assignedTo).fullName : null,
            failedAlerts: db.emergencyAlerts.filter(
              (a) => !a.deletedAt && a.requestId === r.requestId && a.deliveryStatus === "FAILED",
            ).length,
          }))

        const data: EmergencyAlertsReport = {
          meta: {
            reportType: "EMERGENCY_ALERTS",
            periodFrom: q.periodFrom,
            periodTo: q.periodTo,
            generatedAt: nowISO(),
            generatedBy: counselorSummary(ME).fullName,
          },
          totalEvents: emergency.length,
          bySource: countBy<RequestSource>(emergency.map((r) => r.source), ["STUDENT_SOS", "COUNSELOR_INITIATED"]),
          byStatus: countBy<RequestStatus>(emergency.map((r) => r.status), [
            "PENDING",
            "ACKNOWLEDGED",
            "IN_PROGRESS",
            "NEED_RECONTACT",
            "OVERDUE",
            "CLOSED",
          ]),
          falseSosCount: emergency.filter((r) => r.isFalseSOS).length,
          alerts: {
            totalAlerts: alerts.length,
            delivered: alerts.filter((a) => a.deliveryStatus === "DELIVERED").length,
            failed: alerts.filter((a) => a.deliveryStatus === "FAILED").length,
            pending: alerts.filter((a) => a.deliveryStatus === "PENDING").length,
            cancelled: alerts.filter((a) => a.deliveryStatus === "CANCELLED").length,
            blocked: alerts.filter((a) => a.deliveryStatus === "BLOCKED").length,
            recipientAcknowledged: alerts.filter((a) => Boolean(a.recipientAck)).length,
            canHelp: alerts.filter((a) => a.canHelp === true).length,
            cannotHelp: alerts.filter((a) => a.canHelp === false).length,
          },
          openEvents,
        }
        return delay({ reportType: "EMERGENCY_ALERTS", data })
      }
      case "SUPPORT_DEMAND": {
        const groups = ["ACADEMIC", "RELATIONSHIP", "FINANCIAL", "OTHER"] as const
        const labels = { ACADEMIC: "Học tập", RELATIONSHIP: "Quan hệ", FINANCIAL: "Tài chính", OTHER: "Khó khăn khác" }
        const cells = groups.map((g) => {
          const matching = requests.filter((r) => r.issueGroup === g)
          const uniqueCount = new Set(matching.map((r) => r.studentId)).size
          const suppressed = matching.length > 0 && uniqueCount < threshold
          return {
            code: g,
            label: labels[g],
            value: suppressed ? null : matching.length,
            uniqueStudents: suppressed ? null : uniqueCount,
            suppressed,
          }
        })
        const data: SupportDemandReport = {
          meta: {
            reportType: "SUPPORT_DEMAND",
            periodFrom: q.periodFrom,
            periodTo: q.periodTo,
            generatedAt: nowISO(),
            generatedBy: counselorSummary(ME).fullName,
            minAggregationThreshold: threshold,
          },
          uniqueStudents: new Set(requests.map((r) => r.studentId)).size,
          totalRequests: requests.length,
          completedSurveys: db.surveyResults.filter((s) => s.status === "COMPLETE" && inPeriod(s.createdAt)).length,
          byIssueGroup: cells,
          suppressedGroupCount: cells.filter((c) => c.suppressed).length,
          suppressedTotalRequests: null,
        }
        return delay({ reportType: "SUPPORT_DEMAND", data })
      }
      case "APPOINTMENTS": {
        const statuses: AppointmentStatus[] = ["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED", "CANCELLED", "COMPLETED", "NO_SHOW", "EXPIRED"]
        const appts = db.appointments.filter((a) => {
          const slot = db.availability.find((s) => s.availabilityId === a.availabilityId)
          const effectiveCounselorId = a.substituteCounselorId ?? a.counselorId
          const matchCounselor = q.counselorId === undefined || effectiveCounselorId === q.counselorId
          return !a.deletedAt && slot && inPeriod(slot.startTime) && matchCounselor
        })
        const byMonth: AppointmentsReport["byMonth"] = []
        const [sy, sm] = q.periodFrom.slice(0, 7).split("-").map(Number)
        const [ey, em] = q.periodTo.slice(0, 7).split("-").map(Number)
        let y = sy
        let m = sm
        while (y < ey || (y === ey && m <= em)) {
          const ymKey = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`
          const monthAppts = appts.filter((a) => {
            const slot = db.availability.find((s) => s.availabilityId === a.availabilityId)
            return slot ? dateOnly(slot.startTime).startsWith(ymKey) : false
          })
          byMonth.push({
            month: ymKey,
            label: `Thg ${String(m).padStart(2, "0")}/${String(y).padStart(4, "0")}`,
            total: monthAppts.length,
            byStatus: countBy(monthAppts.map((a) => a.status), statuses),
          })
          m += 1
          if (m > 12) {
            m = 1
            y += 1
          }
        }
        const byCounselor = db.counselors
          .map((c) => {
            const cAppts = appts.filter((a) => (a.substituteCounselorId ?? a.counselorId) === c.counselorId)
            return {
              counselorId: c.counselorId,
              fullName: c.fullName,
              total: cAppts.length,
              byStatus: countBy(cAppts.map((a) => a.status), statuses),
            }
          })
          .filter((row) => row.total > 0)
        const data: AppointmentsReport = {
          meta: {
            reportType: "APPOINTMENTS",
            periodFrom: q.periodFrom,
            periodTo: q.periodTo,
            generatedAt: nowISO(),
            generatedBy: counselorSummary(ME).fullName,
          },
          totalAppointments: appts.length,
          byStatus: countBy(appts.map((a) => a.status), statuses),
          byMonth,
          byCounselor,
          availableCounselors: db.counselors.map((c) => ({ counselorId: c.counselorId, fullName: c.fullName })),
        }
        return delay({ reportType: "APPOINTMENTS", data })
      }
      case "ACTIVE_PROFILES": {
        const today = dateOnly(nowISO())
        const limitDate = new Date()
        limitDate.setDate(limitDate.getDate() + 6)
        const dueLimit = dateOnly(limitDate.toISOString())

        const profiles: ActiveProfileReportRow[] = db.supportProfiles
          .filter((p) => p.status === "IN_PROGRESS" && p.assignedCounselorId === ME)
          .map((p) => {
            const item = buildProfileListItem(p.profileId)
            const followUp = item.nextFollowUpDate
            return {
              profileId: p.profileId,
              studentCode: item.student.studentCode,
              studentName: item.student.fullName,
              receivedDate: p.receivedDate,
              assignedCounselor: item.assignedCounselor.fullName,
              lastSupportAt: item.lastSupportAt,
              nextFollowUpDate: followUp,
              followUpOverdue: Boolean(followUp && followUp < today),
            }
          })
          .sort(
            (a, b) =>
              Number(b.followUpOverdue) - Number(a.followUpOverdue) ||
              (a.nextFollowUpDate ?? "\uffff").localeCompare(b.nextFollowUpDate ?? "\uffff") ||
              (a.receivedDate ?? "\uffff").localeCompare(b.receivedDate ?? "\uffff"),
          )

        const data: ActiveProfilesReport = {
          meta: {
            reportType: "ACTIVE_PROFILES",
            periodFrom: null,
            periodTo: today,
            generatedAt: nowISO(),
            generatedBy: counselorSummary(ME).fullName,
          },
          totalActive: profiles.length,
          withoutSession: profiles.filter((r) => r.lastSupportAt === null).length,
          overdueFollowUps: profiles.filter((r) => r.followUpOverdue).length,
          dueWithin7Days: profiles.filter(
            (r) => r.nextFollowUpDate !== null && r.nextFollowUpDate >= today && r.nextFollowUpDate <= dueLimit,
          ).length,
          profiles,
        }
        return delay({ reportType: "ACTIVE_PROFILES", data })
      }
    }
  },

  /** FR-51: mỗi lần xuất được ghi nhật ký. */
  logExport(q: ReportQuery): Promise<{ loggedAt: string }> {
    const exportId = db.systemLogs.filter((l) => l.action === "EXPORT_REPORT").length + 1
    writeLog("EXPORT_REPORT", "ReportExport", exportId)
    void q
    return delay({ loggedAt: nowISO() }, 150)
  },
}

// ----------------------------- Hỗ trợ -------------------------------

function countBy<K extends string>(values: K[], keys: K[]): Record<K, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>
  for (const v of values) out[v] += 1
  return out
}

function hasPendingRecontact(profileId: ID): boolean {
  return db.appointments.some((a) => a.profileId === profileId && a.status === "NO_SHOW" && !recontactedAppointments.has(a.appointmentId))
}

/** Buổi đầu của sinh viên chưa có hồ sơ: tạo hồ sơ do chính chuyên viên phụ trách. */
function ensureProfile(studentId: ID): ID {
  const existing = db.supportProfiles.find((p) => p.studentId === studentId && p.status === "IN_PROGRESS")
  if (existing) return existing.profileId
  const profileId = Math.max(...db.supportProfiles.map((p) => p.profileId)) + 1
  const at = nowISO()
  db.supportProfiles.push({
    profileId,
    studentId,
    assignedCounselorId: ME,
    receivedDate: dateOnly(at),
    status: "IN_PROGRESS",
    summary: null,
    createdAt: at,
    updatedAt: null,
  })
  return profileId
}
