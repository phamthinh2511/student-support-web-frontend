// =====================================================================
// Mock API phía quản trị (/admin/*). Ghi thẳng vào mảng trong ./db để các
// màn khác (đăng nhập, bàn làm việc) thấy thay đổi trong cùng phiên dev.
// Mọi thao tác ghi đều thêm một dòng System_Logs như BE thật (NFR-03).
// =====================================================================

import type {
  AdminConfigView,
  AdminUserListItem,
  AdminUserQuery,
  CreateCounselorRequest,
  DutyShiftView,
  FailedAlertView,
  ID,
  ISODate,
  LogResult,
  SystemLogQuery,
  SystemLogView,
  UpdateConfigRequest,
  UpsertShiftRequest,
  User,
  UserStatus,
} from "@/types"
import { dateOnly } from "./clock"
import * as db from "./db"
import { delay, fail } from "./http"

const ADMIN_ID = db.ADMIN_USER_ID

/** So khớp không phân biệt hoa thường và dấu tiếng Việt: "lan" khớp "Lân". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()

function fullNameOf(u: User): string {
  switch (u.role) {
    case "COUNSELOR":
      return db.counselors.find((c) => c.counselorId === u.userId)?.fullName ?? u.username
    case "STUDENT":
      return db.students.find((s) => s.studentId === u.userId)?.fullName ?? u.username
    case "CONTACT":
      return db.emergencyContacts.find((c) => c.userId === u.userId)?.fullName ?? u.username
    default:
      return "Quản trị viên"
  }
}

function counselorSummary(id: ID) {
  const c = db.counselors.find((x) => x.counselorId === id)
  return { counselorId: id, fullName: c?.fullName ?? `Chuyên viên #${id}` }
}

function writeLog(action: string, targetEntity: string | null, targetEntityId: ID | null, result: LogResult = "SUCCESS") {
  db.systemLogs.push({
    logId: db.systemLogs.length + 1,
    userId: ADMIN_ID,
    action,
    targetEntity,
    targetEntityId,
    result,
    ipAddress: "10.0.12.34",
    createdAt: new Date().toISOString(),
  })
}

/** "2026-10-22" + "07:30" theo giờ địa phương -> ISO UTC. */
const localISO = (date: ISODate, hhmm: string) => new Date(`${date}T${hhmm}:00`).toISOString()

const pad = (n: number, w = 6) => String(n).padStart(w, "0")

/** Mã hiển thị của đối tượng trong nhật ký; chỉ là định danh, không có nội dung. */
function targetCode(entity: string | null, id: ID | null): string | null {
  if (!entity || id === null) return null
  switch (entity) {
    case "SupportRequest":
      return db.supportRequests.find((r) => r.requestId === id)?.requestCode ?? `SK-${pad(id)}`
    case "SupportProfile":
      return `HS-${pad(id)}`
    case "CounselingSession":
      return `PT-${pad(id)}`
    case "EmergencyAlert":
      return `CB-${pad(id)}`
    case "ReportExport":
      return `BC-${pad(id)}`
    case "DutyShift":
      return `CA-${pad(id)}`
    case "User":
      return db.users.find((u) => u.userId === id)?.username ?? null
    default:
      return null
  }
}

export const mockAdminApi = {
  // ----------------------------- Tài khoản ---------------------------

  listUsers(q: AdminUserQuery = {}): Promise<AdminUserListItem[]> {
    const needle = q.q ? fold(q.q.trim()) : ""
    const rank: Record<UserStatus, number> = { PENDING: 0, LOCKED: 1, SUSPENDED: 1, ACTIVE: 2 }
    const items = db.users
      .filter((u) => u.deletedAt === null)
      .map((u) => ({ userId: u.userId, username: u.username, fullName: fullNameOf(u), role: u.role, status: u.status, createdAt: u.createdAt }))
      .filter((u) => (!q.role || u.role === q.role) && (!q.status || u.status === q.status))
      .filter((u) => !needle || fold(u.username).includes(needle) || fold(u.fullName).includes(needle))
      // Việc cần xử lý (chờ kích hoạt) lên đầu, sau đó mới nhất trước.
      .sort((a, b) => rank[a.status] - rank[b.status] || b.createdAt.localeCompare(a.createdAt))
    return delay(items)
  },

  setUserStatus(userId: ID, status: "ACTIVE" | "LOCKED"): Promise<AdminUserListItem> {
    const u = db.users.find((x) => x.userId === userId && x.deletedAt === null)
    if (!u) return fail({ code: "NOT_FOUND", message: "Không tìm thấy tài khoản." })
    if (u.userId === ADMIN_ID) return fail({ code: "FORBIDDEN", message: "Không thể tự khóa tài khoản đang đăng nhập." })
    const action = status === "LOCKED" ? "LOCK_ACCOUNT" : u.status === "PENDING" ? "ACTIVATE_ACCOUNT" : "UNLOCK_ACCOUNT"
    u.status = status
    u.updatedAt = new Date().toISOString()
    writeLog(action, "User", u.userId)
    return delay({ userId: u.userId, username: u.username, fullName: fullNameOf(u), role: u.role, status: u.status, createdAt: u.createdAt })
  },

  /** Từ chối tài khoản chờ kích hoạt = xóa mềm; vẫn giữ nhật ký. */
  rejectUser(userId: ID): Promise<{ userId: ID }> {
    const u = db.users.find((x) => x.userId === userId && x.deletedAt === null)
    if (!u) return fail({ code: "NOT_FOUND", message: "Không tìm thấy tài khoản." })
    if (u.status !== "PENDING") return fail({ code: "VALIDATION_ERROR", message: "Chỉ từ chối được tài khoản đang chờ kích hoạt." })
    u.deletedAt = new Date().toISOString()
    writeLog("REJECT_ACCOUNT", "User", u.userId)
    return delay({ userId })
  },

  createCounselor(req: CreateCounselorRequest): Promise<AdminUserListItem> {
    const username = req.username.trim().toLowerCase()
    const fieldErrors: Record<string, string[]> = {}
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      fieldErrors.username = ["Dùng 3 đến 32 ký tự: chữ thường không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang."]
    } else if (db.users.some((u) => u.username === username)) {
      fieldErrors.username = [`Tên đăng nhập “${username}” đã tồn tại.`]
    }
    if (!req.fullName.trim()) fieldErrors.fullName = ["Nhập họ tên chuyên viên."]
    if (req.internalPhone && !/^[0-9]{9,11}$/.test(req.internalPhone)) fieldErrors.internalPhone = ["Số nội bộ gồm 9 đến 11 chữ số."]
    if (Object.keys(fieldErrors).length) {
      return fail({ code: "VALIDATION_ERROR", message: "Kiểm tra lại các trường được đánh dấu.", fieldErrors })
    }

    const now = new Date().toISOString()
    const id = Math.max(...db.counselors.map((c) => c.counselorId)) + 1
    db.counselors.push({
      counselorId: id,
      fullName: req.fullName.trim(),
      specialization: req.specialization?.trim() || null,
      internalPhone: req.internalPhone || null,
      createdAt: now,
      updatedAt: null,
    })
    db.users.push({ userId: id, username, role: "COUNSELOR", status: "ACTIVE", createdAt: now, updatedAt: null, deletedAt: null })
    writeLog("CREATE_ACCOUNT", "User", id)
    return delay({ userId: id, username, fullName: req.fullName.trim(), role: "COUNSELOR" as const, status: "ACTIVE" as const, createdAt: now })
  },

  listCounselors() {
    const active = new Set(db.users.filter((u) => u.role === "COUNSELOR" && u.status === "ACTIVE" && !u.deletedAt).map((u) => u.userId))
    return delay(db.counselors.filter((c) => active.has(c.counselorId)).map((c) => counselorSummary(c.counselorId)))
  },

  // ----------------------------- Lịch trực ---------------------------

  /** Ca có shiftDate trong [from, to] (YYYY-MM-DD, tính cả hai đầu). */
  listShifts(from: ISODate, to: ISODate): Promise<DutyShiftView[]> {
    const items = db.dutyShifts
      .filter((s) => s.shiftDate >= from && s.shiftDate <= to)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => ({ ...s, primary: counselorSummary(s.primaryCounselorId), backup: counselorSummary(s.backupCounselorId) }))
    return delay(items)
  },

  upsertShift(req: UpsertShiftRequest): Promise<DutyShiftView> {
    const fieldErrors: Record<string, string[]> = {}
    if (!req.primaryCounselorId) fieldErrors.primaryCounselorId = ["Chọn chuyên viên trực chính."]
    if (!req.backupCounselorId) fieldErrors.backupCounselorId = ["Chọn chuyên viên dự phòng."]
    else if (req.backupCounselorId === req.primaryCounselorId) {
      fieldErrors.backupCounselorId = ["Dự phòng phải khác chuyên viên trực chính."]
    }
    if (!req.startTime || !req.endTime || req.endTime <= req.startTime) fieldErrors.endTime = ["Giờ kết thúc phải sau giờ bắt đầu."]
    if (Object.keys(fieldErrors).length) {
      return fail({ code: "SHIFT_INVALID", message: "Mỗi ca cần 1 trực chính và 1 dự phòng khác nhau, giờ hợp lệ.", fieldErrors })
    }

    const startTime = localISO(req.shiftDate, req.startTime)
    const endTime = localISO(req.shiftDate, req.endTime)
    const clash = db.dutyShifts.find(
      (s) => s.shiftId !== req.shiftId && s.startTime < endTime && startTime < s.endTime,
    )
    if (clash) {
      return fail({ code: "SHIFT_INVALID", message: "Ca này trùng giờ với một ca đã có. Sửa ca cũ hoặc đổi giờ.", details: { shiftId: clash.shiftId } })
    }

    let shift = req.shiftId ? db.dutyShifts.find((s) => s.shiftId === req.shiftId) : undefined
    if (req.shiftId && !shift) return fail({ code: "NOT_FOUND", message: "Ca trực không còn tồn tại." })
    if (!shift) {
      shift = {
        shiftId: Math.max(0, ...db.dutyShifts.map((s) => s.shiftId)) + 1,
        shiftDate: req.shiftDate,
        startTime,
        endTime,
        primaryCounselorId: req.primaryCounselorId,
        backupCounselorId: req.backupCounselorId,
        escalationContactId: ADMIN_ID,
        createdAt: new Date().toISOString(),
      }
      db.dutyShifts.push(shift)
    } else {
      Object.assign(shift, {
        shiftDate: req.shiftDate,
        startTime,
        endTime,
        primaryCounselorId: req.primaryCounselorId,
        backupCounselorId: req.backupCounselorId,
      })
    }
    writeLog("UPSERT_SHIFT", "DutyShift", shift.shiftId)
    return delay({ ...shift, primary: counselorSummary(shift.primaryCounselorId), backup: counselorSummary(shift.backupCounselorId) })
  },

  // ----------------------------- Cấu hình ----------------------------

  getConfig(): Promise<AdminConfigView> {
    return delay({ config: db.systemConfig, serviceHours: [...db.serviceHours].sort((a, b) => a.dayOfWeek - b.dayOfWeek) })
  },

  updateConfig(req: UpdateConfigRequest): Promise<AdminConfigView> {
    const fieldErrors: Record<string, string[]> = {}
    const int = (key: keyof UpdateConfigRequest, min: number, max: number, label: string) => {
      const v = req[key] as number
      if (!Number.isInteger(v) || v < min || v > max) fieldErrors[key] = [`${label} là số nguyên từ ${min} đến ${max}.`]
    }
    int("sessionDurationMinutes", 15, 240, "Thời lượng buổi")
    int("backupEscalationMinutes", 1, 30, "Mốc chuyển dự phòng")
    int("overdueMinutes", 2, 60, "Mốc quá hạn")
    int("contactResponseDeadlineMinutes", 5, 240, "Thời hạn phản hồi")
    int("minAggregationThreshold", 1, 50, "Ngưỡng gộp nhóm")
    if (!fieldErrors.overdueMinutes && !fieldErrors.backupEscalationMinutes && req.overdueMinutes <= req.backupEscalationMinutes) {
      fieldErrors.overdueMinutes = ["Mốc quá hạn phải lớn hơn mốc chuyển dự phòng."]
    }
    if (req.emergencyPhone && !/^[0-9]{3,11}$/.test(req.emergencyPhone)) fieldErrors.emergencyPhone = ["Số điện thoại gồm 3 đến 11 chữ số."]
    for (const h of req.serviceHours) {
      if (h.closeTime <= h.openTime) fieldErrors[`serviceHours.${h.dayOfWeek}`] = ["Giờ đóng cửa phải sau giờ mở cửa."]
    }
    if (Object.keys(fieldErrors).length) {
      return fail({ code: "VALIDATION_ERROR", message: "Chưa lưu: kiểm tra lại các trường được đánh dấu.", fieldErrors })
    }

    const { serviceHours, ...config } = req
    Object.assign(db.systemConfig, config, { unitName: config.unitName?.trim() || null, updatedAt: new Date().toISOString() })
    db.serviceHours.splice(
      0,
      db.serviceHours.length,
      ...serviceHours.map((h) => ({ serviceHourId: h.dayOfWeek, ...h })),
    )
    writeLog("UPDATE_CONFIG", "SystemConfig", db.systemConfig.configId)
    return mockAdminApi.getConfig()
  },

  // ----------------------------- Nhật ký & lỗi gửi -------------------

  listLogs(q: SystemLogQuery = {}): Promise<SystemLogView[]> {
    const fromMs = q.from ? new Date(`${q.from}T00:00:00`).getTime() : null
    const needle = q.username ? fold(q.username.trim()) : ""
    const items = db.systemLogs
      .map((l) => ({
        logId: l.logId,
        createdAt: l.createdAt,
        username: l.userId === null ? null : (db.users.find((u) => u.userId === l.userId)?.username ?? `#${l.userId}`),
        action: l.action,
        targetEntity: l.targetEntity,
        targetCode: targetCode(l.targetEntity, l.targetEntityId),
        result: l.result,
      }))
      .filter((l) => !needle || fold(l.username ?? "hệ thống").includes(needle))
      .filter((l) => !q.action || l.action === q.action)
      .filter((l) => fromMs === null || Date.parse(l.createdAt) >= fromMs)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return delay(items)
  },

  listFailedAlerts(): Promise<FailedAlertView[]> {
    const items = db.emergencyAlerts
      .filter((a): a is typeof a & { deliveryStatus: FailedAlertView["deliveryStatus"] } =>
        a.deliveryStatus === "FAILED" || a.deliveryStatus === "BLOCKED" || a.deliveryStatus === "CANCELLED",
      )
      .map((a) => {
        const contact = a.contactId ? db.emergencyContacts.find((c) => c.contactId === a.contactId) : undefined
        return {
          alertId: a.alertId,
          createdAt: a.createdAt,
          requestId: a.requestId,
          requestCode: db.supportRequests.find((r) => r.requestId === a.requestId)?.requestCode ?? `#${a.requestId}`,
          recipientType: a.recipientType,
          recipientName: contact?.fullName ?? "Đầu mối Phòng CTSV",
          contactPriority: contact?.priority ?? null,
          deliveryStatus: a.deliveryStatus,
          errorCode: db.notifications.find((n) => n.alertId === a.alertId && n.status === "FAILED")?.errorCode ?? null,
          calledAfterFailure: db.callLogs.some(
            (c) => c.requestId === a.requestId && c.targetType === "CONTACT" && c.contactId === a.contactId && c.calledAt >= a.createdAt,
          ),
        }
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return delay(items)
  },
}

/** Ngày hôm nay theo giờ địa phương, dạng YYYY-MM-DD. */
export const todayISODate = () => dateOnly(new Date().toISOString())
