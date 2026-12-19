// =====================================================================
// API contracts (request payload / response) cho phía CHUYÊN VIÊN.
// Quy ước:
//  - Thành công: HTTP 2xx + body là dữ liệu trực tiếp (hoặc Paginated<T>).
//  - Lỗi: HTTP 4xx/5xx + ApiError.
//  - Thao tác ghi đè dữ liệu có version dùng optimistic concurrency
//    qua `baseVersion` -> 409 VERSION_CONFLICT nếu đã có người sửa.
// =====================================================================

import type {
  CallLog,
  EmergencyAlert,
  ID,
  ISODate,
  ISODateTime,
  Notification,
  RequestAction,
  RequestHandover,
  SessionNoteVersion,
  SupportPlan,
  SupportRequest,
} from "./entities"
import type {
  AppointmentStatus,
  CallResult,
  CallTarget,
  IssueGroup,
  ReportType,
  RequestActionType,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  UserRole,
  UserStatus,
} from "./enums"
import type {
  AppointmentListItem,
  AvailabilitySlotView,
  CallLogView,
  CounselingSessionDetail,
  EmergencyAlertView,
  RequestActionView,
  RequestDetail,
  RequestListItem,
  RequestUpdateView,
} from "./view-models"

// ----------------------------- Chung ---------------------------------

export interface Paginated<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface PageQuery {
  page?: number
  pageSize?: number
}

export type SortOrder = "asc" | "desc"

export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "ACCOUNT_LOCKED" // FR-43
  | "FORBIDDEN" // NFR-03 - BE ghi System_Logs DENIED
  | "NOT_FOUND"
  | "VALIDATION_ERROR" // NFR-12
  | "VERSION_CONFLICT"
  | "ALREADY_ACKNOWLEDGED" // 2 chuyên viên cùng bấm "Đã tiếp nhận"
  | "CONSENT_REVOKED" // FR-09, US22
  | "CONTACT_UNVERIFIED" // FR-06
  | "CLOSE_PRECONDITION_FAILED" // FR-39, FR-54
  | "SLOT_CONFLICT" // BR-02
  | "SHIFT_INVALID" // US30
  | "INTERNAL_ERROR"

export interface ApiError {
  code: ApiErrorCode
  message: string
  /** Lỗi theo field cho react-hook-form `setError`. */
  fieldErrors?: Record<string, string[]>
  /** Thông tin bổ sung, vd danh sách điều kiện đóng còn thiếu. */
  details?: Record<string, unknown>
  traceId?: string
}

// ----------------------------- Auth ----------------------------------

export interface LoginRequest {
  username: string
  password: string
}

/** Token nằm trong cookie httpOnly; body chỉ trả thông tin phiên. */
export interface AuthUser {
  userId: ID
  username: string
  role: UserRole
  status: UserStatus
  displayName: string
  /** Có khi role = COUNSELOR (CounselorID = UserID). */
  counselorId: ID | null
  avatarUrl?: string | null
}

export interface LoginResponse {
  user: AuthUser
  expiresAt: ISODateTime
}

export type MeResponse = LoginResponse

export interface RegisterDeviceTokenRequest {
  fcmToken: string
  platform: "WEB"
}

// ----------------------------- Sự kiện / Ticket ----------------------

export type AssigneeFilter = "me" | "unassigned" | "all" | ID

export type RequestSortField = "createdAt" | "severityLevel" | "updatedAt" | "status"

export interface RequestListQuery extends PageQuery {
  status?: RequestStatus[]
  source?: RequestSource[]
  severity?: (SeverityLevel | "UNSET")[]
  issueGroup?: IssueGroup[]
  assignee?: AssigneeFilter
  isOutOfHours?: boolean
  includeFalseSOS?: boolean
  /** Tìm theo mã theo dõi, mã SV, tên SV. */
  q?: string
  createdFrom?: ISODate
  createdTo?: ISODate
  sortBy?: RequestSortField
  sortOrder?: SortOrder
}

export type RequestListResponse = Paginated<RequestListItem>
export type RequestDetailResponse = RequestDetail

/** POST /requests/:id/acknowledge  (US31) */
export interface AcknowledgeRequestResponse {
  request: Pick<SupportRequest, "requestId" | "status" | "assignedTo" | "acknowledgedAt" | "updatedAt">
}

/** PATCH /requests/:id/severity  (FR-15) */
export interface SetSeverityRequest {
  severityLevel: SeverityLevel
  note?: string
}

/** POST /requests/:id/call-logs  (US21, US26, FR-38, FR-54) */
export type CreateCallLogRequest =
  | { targetType: Extract<CallTarget, "STUDENT">; contactId?: never; calledAt: ISODateTime; result: CallResult; note?: string; phoneUsed: string }
  | { targetType: Extract<CallTarget, "CONTACT">; contactId: ID; calledAt: ISODateTime; result: CallResult; note?: string }

export type CreateCallLogResponse = CallLogView

/** POST /requests/:id/actions  - ghi chú nội bộ / hành động (FR-39) */
export interface CreateRequestActionRequest {
  actionType: RequestActionType
  note: string
}
export type CreateRequestActionResponse = RequestActionView

/** POST /requests/:id/updates - chuyên viên bổ sung thông tin hiển thị cho SV */
export interface CreateRequestUpdateRequest {
  content: string
}
export type CreateRequestUpdateResponse = RequestUpdateView

/** POST /requests/:id/transfer  (FR-16) - chuyển cho chuyên viên phù hợp */
export interface TransferRequestRequest {
  toCounselorId: ID
  note: string
}

/** POST /requests/:id/handover  (FR-42, US34) - bàn giao ca */
export interface HandoverRequestRequest {
  toCounselorId: ID
  note: string
}
export type HandoverRequestResponse = RequestHandover

/** POST /requests/:id/false-sos  (FR-40, US28) */
export interface MarkFalseSosRequest {
  reason: string
  verifyResult?: string
  /** Gửi đính chính tới người liên hệ đã nhận cảnh báo. */
  sendCorrection: boolean
}

/** POST /requests/:id/close  (FR-39, US27) */
export interface CloseRequestRequest {
  resolutionNote: string
  /** Xác nhận đã bàn giao cho đơn vị/người tiếp nhận khác (thay cho kết quả xử lý). */
  handoverConfirmed?: boolean
  /** Kế hoạch tiếp theo - tạo SupportPlan version mới nếu có profileId. */
  nextPlan?: { plan: string; nextFollowUpDate?: ISODate }
}

export interface CloseRequestResponse {
  request: Pick<SupportRequest, "requestId" | "status" | "closedAt" | "closedBy" | "resolutionNote">
}

/** POST /requests/emergency  (FR-32, US22) - chuyên viên tự khởi tạo */
export interface CreateCounselorEmergencyRequest {
  studentId: ID
  profileId?: ID
  reason: string
  issueGroup?: IssueGroup
  severityLevel: Extract<SeverityLevel, "EMERGENCY">
}
export interface CreateCounselorEmergencyResponse {
  request: SupportRequest
}

/**
 * POST /requests/:id/alerts  (FR-28, FR-32, FR-33)
 * Chuyên viên CHỈ gửi theo CONSENT. Chia sẻ ngoại lệ do ADMIN thực hiện.
 */
export type CreateEmergencyAlertRequest =
  | {
      recipientType: "CONTACT"
      contactId: ID
      /** FR-33: chọn người liên hệ khác thay gia đình -> bắt buộc lý do. */
      alternateRecipientReason?: string
    }
  | {
      recipientType: "SCHOOL_FOCAL_POINT"
      alternateRecipientReason: string
    }

export type CreateEmergencyAlertResponse = EmergencyAlertView

/** POST /admin/alerts/exception  (FR-34, US23) - chỉ ADMIN; FE chuyên viên chỉ hiển thị. */
export interface CreateExceptionAlertRequest {
  requestId: ID
  recipientType: EmergencyAlert["recipientType"]
  contactId?: ID
  exceptionReason: string
  exceptionBasis: string
  exceptionScope: string
}

// ----------------------------- Lịch hẹn ------------------------------

export interface AppointmentListQuery extends PageQuery {
  status?: AppointmentStatus[]
  from?: ISODate
  to?: ISODate
  /** "mine" gồm cả lịch thay buổi (substitute) */
  scope?: "mine" | "substitute" | "all"
  needsSessionNote?: boolean
  q?: string
}
export type AppointmentListResponse = Paginated<AppointmentListItem>

/** POST /appointments/:id/confirm  (FR-20) - body rỗng */
export type ConfirmAppointmentResponse = AppointmentListItem

/** POST /appointments/:id/outcome  (FR-22) */
export interface SetAppointmentOutcomeRequest {
  status: Extract<AppointmentStatus, "COMPLETED" | "NO_SHOW">
}

/** POST /appointments/:id/cancel */
export interface CancelAppointmentRequest {
  reason: string
}

/** POST /appointments/:id/reschedule-response  (FR-21) */
export type RespondRescheduleRequest =
  | { accept: true; newAvailabilityId: ID }
  | { accept: false; reason: string }

/** GET /availability?from&to */
export interface AvailabilityQuery {
  counselorId?: ID
  from: ISODate
  to: ISODate
}
export type AvailabilityListResponse = AvailabilitySlotView[]

/** POST /availability  (FR-17) - BE tự chia khoảng thành các suất theo sessionDurationMinutes */
export interface CreateAvailabilityRequest {
  startTime: ISODateTime
  endTime: ISODateTime
}
export type CreateAvailabilityResponse = AvailabilitySlotView[]

// ----------------------------- Phiên tham vấn & kế hoạch -------------

type SessionNoteFields = Pick<
  SessionNoteVersion,
  "content" | "assessment" | "sharedInstructions" | "nextAppointmentDate"
>

/** POST /sessions  (FR-23) */
export interface CreateSessionRequest extends SessionNoteFields {
  appointmentId: ID
  sessionTime: ISODateTime
}

/** POST /sessions/:id/versions  (FR-25) - luôn tạo version mới */
export interface CreateSessionNoteVersionRequest extends SessionNoteFields {
  baseVersion: number
}
export type SessionDetailResponse = CounselingSessionDetail

/** POST /profiles/:id/plans  (FR-25, FR-26) */
export interface CreateSupportPlanVersionRequest
  extends Pick<SupportPlan, "plan" | "nextFollowUpDate" | "referralResult"> {
  baseVersion: number | null
}

// ----------------------------- Khảo sát ------------------------------

/** POST /surveys/:id/approve  (FR-12) - chỉ chuyên viên */
export interface ApproveSurveyRequest {
  setActiveVersion: boolean
}

// ----------------------------- Báo cáo -------------------------------

export interface ReportQuery {
  reportType: ReportType
  periodFrom: ISODate
  periodTo: ISODate
  counselorId?: ID
}

export interface ReportMeta {
  reportType: ReportType
  periodFrom?: ISODate | null
  periodTo: ISODate
  generatedAt: ISODateTime
  generatedBy: string
  minAggregationThreshold?: number | null
}

/** Ô số liệu bị gộp khi nhỏ hơn MinAggregationThreshold (FR-52, US39). */
export interface AggregatedCell {
  code?: string
  label: string
  value: number | null
  uniqueStudents?: number | null
  suppressed: boolean
}

export interface SupportDemandReport {
  meta?: ReportMeta
  uniqueStudents: number
  totalRequests: number
  completedSurveys: number
  byIssueGroup: AggregatedCell[]
  suppressedGroupCount?: number
  suppressedTotalRequests?: number | null
}

export interface MonthlyAppointmentsBucket {
  month: string
  label: string
  total: number
  byStatus: Record<AppointmentStatus, number>
}

export interface AppointmentsReport {
  meta?: ReportMeta
  totalAppointments: number
  byStatus: Record<AppointmentStatus, number>
  byMonth: MonthlyAppointmentsBucket[]
  byCounselor: { counselorId: ID; fullName: string; total?: number; byStatus: Record<AppointmentStatus, number> }[]
  availableCounselors?: { counselorId: ID; fullName: string }[]
}

export interface ReportExportResult {
  exportId?: ID
  reportType: ReportType
  periodFrom: ISODate
  periodTo: ISODate
  format: "VIEW" | "PDF"
  exportedAt: ISODateTime
  exportedBy: string
}

export interface AlertDeliverySummary {
  totalAlerts: number
  delivered: number
  failed: number
  pending: number
  cancelled: number
  blocked: number
  recipientAcknowledged: number
  canHelp: number
  cannotHelp: number
}

export interface OpenEmergencyEvent {
  requestId: ID
  requestCode: string
  source: RequestSource
  status: RequestStatus
  createdAt: ISODateTime
  assignedCounselor: string | null
  failedAlerts: number
}

export interface EmergencyAlertsReport {
  meta?: ReportMeta
  totalEvents: number
  bySource: Partial<Record<RequestSource, number>>
  byStatus: Partial<Record<RequestStatus, number>>
  falseSosCount: number
  alerts: AlertDeliverySummary
  openEvents: OpenEmergencyEvent[]
}

export interface ActiveProfileReportRow {
  profileId: ID
  studentCode: string
  studentName: string
  receivedDate: ISODate
  assignedCounselor: string
  lastSupportAt: ISODateTime | null
  nextFollowUpDate: ISODate | null
  followUpOverdue: boolean
}

export interface ActiveProfilesReport {
  meta?: ReportMeta
  totalActive: number
  withoutSession: number
  overdueFollowUps: number
  dueWithin7Days: number
  profiles: ActiveProfileReportRow[]
}

export type ReportResponse =
  | { reportType: "SUPPORT_DEMAND"; data: SupportDemandReport }
  | { reportType: "APPOINTMENTS"; data: AppointmentsReport }
  | { reportType: "EMERGENCY_ALERTS"; data: EmergencyAlertsReport }
  | { reportType: "ACTIVE_PROFILES"; data: ActiveProfilesReport }

/** POST /reports/export -> application/pdf stream (không có URL công khai, FR-51). */
export interface ExportReportRequest extends ReportQuery {
  format: "PDF"
}

// ----------------------------- Thông báo -----------------------------

export interface InAppNotification extends Notification {
  title: string
  body: string
  /** Đường dẫn nội bộ, vd /tickets/12 */
  href: string | null
  readAt: ISODateTime | null
}

// ----------------------------- Realtime (WS/SSE) ---------------------

/** Sự kiện đẩy về màn hình tiếp nhận (NFR-05: ≤ 5 giây). */
export type QueueRealtimeEvent =
  | { type: "REQUEST_CREATED"; payload: RequestListItem }
  | { type: "REQUEST_UPDATED"; payload: RequestListItem }
  | { type: "REQUEST_ESCALATED"; payload: { requestId: ID; level: "BACKUP" | "OVERDUE"; at: ISODateTime } }
  | { type: "ALERT_STATUS_CHANGED"; payload: { requestId: ID; alert: EmergencyAlertView } }
  | { type: "STUDENT_UPDATE_ADDED"; payload: { requestId: ID; update: RequestUpdateView } }
  | { type: "CALL_LOGGED"; payload: { requestId: ID; call: CallLog } }
  | { type: "ACTION_ADDED"; payload: { requestId: ID; action: RequestAction } }
  | { type: "NOTIFICATION"; payload: InAppNotification }
