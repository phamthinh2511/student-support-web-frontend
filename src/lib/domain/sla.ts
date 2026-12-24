// =====================================================================
// Quy tắc nghiệp vụ thuần (không phụ thuộc React) - dùng chung cho
// store, component và mock. BE vẫn là nguồn sự thật; FE chỉ tính để
// hiển thị đếm ngược và chặn thao tác sớm.
// =====================================================================

import { parseApiTime } from "@/lib/format"
import type {
  EmergencyAlert,
  ID,
  RequestDetail,
  RequestListItem,
  SystemConfig,
} from "@/types"

const MINUTE = 60_000

type SlaConfig = Pick<SystemConfig, "backupEscalationMinutes" | "overdueMinutes">

export type AckSlaPhase =
  | "NOT_APPLICABLE" // yêu cầu thường, hoặc đã đóng
  | "ACKNOWLEDGED"
  | "OUT_OF_HOURS" // BR-15: không cam kết theo dõi real-time
  | "ON_TIME" // < 3 phút
  | "BACKUP_ESCALATED" // 3-8 phút: đã chuyển dự phòng
  | "OVERDUE" // ≥ 8 phút

export interface AckSlaState {
  phase: AckSlaPhase
  elapsedMs: number
  /** Còn bao lâu tới mốc chuyển dự phòng; null nếu đã qua / không áp dụng. */
  msToBackup: number | null
  msToOverdue: number | null
}

type AckSlaInput = Pick<
  RequestListItem,
  | "source"
  | "status"
  | "createdAt"
  | "acknowledgedAt"
  | "isOutOfHours"
  | "backupNotifiedAt"
  | "escalatedToSupervisorAt"
>

/**
 * FR-53 / US32: mốc 3 phút (dự phòng) và 8 phút (quá hạn) kể từ khi tạo SOS.
 * Pha "đã chuyển dự phòng" / "quá hạn" lấy theo mốc BE đã thực hiện (backupNotifiedAt,
 * escalatedToSupervisorAt), không suy từ đồng hồ: tránh báo đã leo thang khi BE chưa làm.
 */
export function getAckSla(req: AckSlaInput, now: number, cfg: SlaConfig): AckSlaState {
  const elapsedMs = Math.max(0, now - parseApiTime(req.createdAt))
  const base = { elapsedMs, msToBackup: null, msToOverdue: null }

  if (req.source !== "STUDENT_SOS" || req.status === "CLOSED") return { ...base, phase: "NOT_APPLICABLE" }
  if (req.acknowledgedAt) return { ...base, phase: "ACKNOWLEDGED" }

  const msToBackup = Math.max(0, cfg.backupEscalationMinutes * MINUTE - elapsedMs)
  const msToOverdue = Math.max(0, cfg.overdueMinutes * MINUTE - elapsedMs)

  if (req.status === "OVERDUE" || req.escalatedToSupervisorAt) return { ...base, phase: "OVERDUE" }
  // Qua mốc mà BE chưa ghi nhận (job quét mỗi ~20 giây) thì đếm ngược dừng ở 00:00, chưa đổi pha.
  if (req.backupNotifiedAt) return { ...base, phase: "BACKUP_ESCALATED", msToOverdue }
  // Xét sau hai mốc trên: SOS đêm được BE báo chuyên viên khi vào giờ làm thì hiện như SOS đã leo thang.
  if (req.isOutOfHours) return { ...base, phase: "OUT_OF_HOURS" }
  return { ...base, phase: "ON_TIME", msToBackup, msToOverdue }
}

/** SOS chưa ai nhận, kể cả ca bị trả về "Cần liên hệ lại": còn phải báo động cho mọi chuyên viên. */
export function isUnclaimedSos(item: { source: string; status: string; assignedTo: unknown }): boolean {
  return (
    item.source === "STUDENT_SOS" &&
    item.assignedTo === null &&
    (item.status === "PENDING" || item.status === "OVERDUE" || item.status === "NEED_RECONTACT")
  )
}

/** FR-38: FCM lỗi hoặc quá hạn phản hồi mà người nhận chưa xác nhận. */
export function isAlertResponseOverdue(
  alert: Pick<EmergencyAlert, "deliveryStatus" | "sentAt" | "recipientAck">,
  now: number,
  cfg: Pick<SystemConfig, "contactResponseDeadlineMinutes">,
): boolean {
  if (alert.recipientAck) return false
  if (alert.deliveryStatus === "FAILED") return true
  if (alert.deliveryStatus !== "DELIVERED" || !alert.sentAt) return false
  return now - parseApiTime(alert.sentAt) >= cfg.contactResponseDeadlineMinutes * MINUTE
}

/**
 * Thứ tự ưu tiên trong hàng đợi (số nhỏ = lên đầu).
 * Quá hạn > SOS đã leo thang > SOS mới > cần liên hệ lại > khẩn cấp đang xử lý > ...
 */
export function getQueuePriority(req: RequestListItem, now: number, cfg: SlaConfig): number {
  if (req.status === "CLOSED") return 99
  const sla = getAckSla(req, now, cfg)
  if (sla.phase === "OVERDUE") return 0
  if (sla.phase === "BACKUP_ESCALATED") return 1
  if (sla.phase === "ON_TIME") return 2
  if (req.status === "NEED_RECONTACT") return 3
  if (sla.phase === "OUT_OF_HOURS") return 4
  if (req.severityLevel === "EMERGENCY") return 5
  if (req.status === "PENDING") return req.severityLevel === "PRIORITY" ? 6 : 7
  if (req.severityLevel === "PRIORITY") return 8
  return 9
}

function triageRiskRank(item: RequestListItem): number {
  const s = item.alertSummary
  const canHelp = s.canHelp ?? 0
  const cannotHelp = s.cannotHelp ?? 0
  if (canHelp === 0 && (s.failed > 0 || cannotHelp > 0)) return 0
  if (canHelp === 0) return 1
  return 2
}

export function compareQueueItems(now: number, cfg: SlaConfig) {
  return (a: RequestListItem, b: RequestListItem) =>
    getQueuePriority(a, now, cfg) - getQueuePriority(b, now, cfg) ||
    triageRiskRank(a) - triageRiskRank(b) ||
    parseApiTime(a.createdAt) - parseApiTime(b.createdAt)
}

// ----------------------------- Đóng sự kiện ---------------------------

export type CloseBlocker =
  | "ALREADY_CLOSED"
  | "NOT_ASSIGNEE" // BR-06: chỉ người phụ trách được đóng
  | "NOT_ACKNOWLEDGED"
  | "MISSING_STUDENT_CALL" // FR-54
  | "MISSING_RESOLUTION" // FR-39

export const CLOSE_BLOCKER_LABEL: Record<CloseBlocker, string> = {
  ALREADY_CLOSED: "Sự kiện đã kết thúc.",
  NOT_ASSIGNEE: "Chỉ chuyên viên phụ trách mới được kết thúc sự kiện.",
  NOT_ACKNOWLEDGED: "Sự kiện chưa được bấm \"Đã tiếp nhận\".",
  MISSING_STUDENT_CALL: "SOS chưa có nhật ký cuộc gọi tới sinh viên.",
  MISSING_RESOLUTION: "Cần ghi kết quả xử lý hoặc xác nhận bàn giao.",
}

export function getCloseBlockers(
  req: Pick<RequestDetail, "source" | "status" | "acknowledgedAt" | "assignedTo" | "callLogs">,
  input: { resolutionNote: string },
  currentCounselorId: ID | null,
): CloseBlocker[] {
  if (req.status === "CLOSED") return ["ALREADY_CLOSED"]
  const blockers: CloseBlocker[] = []
  if (req.assignedTo !== currentCounselorId) blockers.push("NOT_ASSIGNEE")
  if (!req.acknowledgedAt && req.source !== "COUNSELOR_INITIATED") blockers.push("NOT_ACKNOWLEDGED")
  if (req.source === "STUDENT_SOS" && !req.callLogs.some((c) => c.targetType === "STUDENT")) {
    blockers.push("MISSING_STUDENT_CALL")
  }
  // ResolutionNote luôn bắt buộc (schema); nội dung có thể là kết quả xử lý hoặc thông tin bàn giao.
  if (!input.resolutionNote.trim()) blockers.push("MISSING_RESOLUTION")
  return blockers
}
