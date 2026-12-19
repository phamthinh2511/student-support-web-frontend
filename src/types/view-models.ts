// =====================================================================
// View models - dữ liệu đã "join" sẵn mà BE trả cho màn hình CHUYÊN VIÊN.
// Nguyên tắc riêng tư áp dụng ngay ở tầng type:
//  - Chuyên viên thay buổi (US17) dùng SubstituteAppointmentView, không
//    có ghi chú chuyên môn / kết quả khảo sát.
//  - Người liên hệ chỉ hiện thông tin tối thiểu (BR-05).
// =====================================================================

import type {
  Appointment,
  CallLog,
  Counselor,
  CounselingSession,
  DutyShift,
  EmergencyAlert,
  EmergencyContact,
  ID,
  ISODate,
  ISODateTime,
  ProfileAssignment,
  RequestAction,
  RequestHandover,
  RequestUpdate,
  ServiceHour,
  SessionNoteVersion,
  Student,
  SupportPlan,
  SupportProfile,
  SupportRequest,
  SurveyResult,
  SystemConfig,
} from "./entities"
import type {
  CallResult,
  IssueGroup,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  ShiftRole,
  UserRole,
} from "./enums"

// ----------------------------- Tóm tắt dùng chung ---------------------

export type CounselorSummary = Pick<Counselor, "counselorId" | "fullName"> & { avatarUrl?: string | null }

export type StudentSummary = Pick<
  Student,
  "studentId" | "studentCode" | "fullName" | "faculty" | "phoneNumber" | "isPhoneVerified"
> & { avatarUrl?: string | null }

/** Người tạo một mục trong timeline; role giúp tách SV / CV / hệ thống. */
export interface ActorSummary {
  userId: ID
  displayName: string
  role: UserRole
}

// ----------------------------- Hàng đợi sự kiện ----------------------

export interface AlertSummary {
  total: number
  delivered: number
  failed: number
  /** BLOCKED + CANCELLED (quyền chia sẻ bị thu hồi). */
  blocked: number
  /** Số người nhận đã xác nhận trên cổng phản hồi. */
  acknowledged: number
  canHelp?: number
  cannotHelp?: number
  usedSchoolFallback: boolean
}

/** Một dòng trong TicketQueue. */
export interface RequestListItem {
  requestId: ID
  requestCode: string
  source: RequestSource
  status: RequestStatus
  severityLevel: SeverityLevel | null
  issueGroup: IssueGroup | null
  /** Mô tả rút gọn ≤ 140 ký tự. */
  descriptionPreview: string | null
  student: StudentSummary
  assignedTo: CounselorSummary | null
  profileId: ID | null
  isOutOfHours: boolean
  isFalseSOS: boolean
  createdAt: ISODateTime
  acknowledgedAt: ISODateTime | null
  backupNotifiedAt: ISODateTime | null
  escalatedToSupervisorAt: ISODateTime | null
  closedAt: ISODateTime | null
  updatedAt: ISODateTime | null
  alertSummary: AlertSummary
  /** Đã có ít nhất 1 cuộc gọi tới sinh viên (FR-54). */
  hasStudentCallLog: boolean
  lastCallResult: CallResult | null
  hasMisclickNote?: boolean
  /** Có thông tin bổ sung từ sinh viên mà chuyên viên chưa xem. */
  unreadStudentUpdates: number
  internalNoteCount: number
}

// ----------------------------- Chi tiết sự kiện ----------------------

export interface ContactView
  extends Pick<
    EmergencyContact,
    "contactId" | "priority" | "fullName" | "relationship" | "phoneNumber" | "isVerified" | "alertPermission"
  > {
  /** Có thể chọn làm người nhận cảnh báo (đã xác minh + còn quyền) - FR-06, FR-09. */
  isEligibleRecipient: boolean
  /** Thời điểm cấp/thu hồi quyền gần nhất (FR-08). */
  lastConsentChangeAt: ISODateTime | null
}

export interface StudentDetailForCounselor extends Student {
  contacts: ContactView[]
}

export interface RequestUpdateView extends RequestUpdate {
  author: ActorSummary
  /** Tính phía FE dựa trên lastSeenAt của chuyên viên. */
  isUnread?: boolean
}

export interface RequestActionView extends RequestAction {
  performer: CounselorSummary
}

export interface RequestHandoverView extends RequestHandover {
  from: CounselorSummary
  to: CounselorSummary
}

export interface CallLogView extends CallLog {
  caller: CounselorSummary
  /** Tên người liên hệ khi targetType = CONTACT. */
  contactName: string | null
  contactPriority: 1 | 2 | null
}

export interface EmergencyAlertView extends EmergencyAlert {
  /** "Mẹ - Nguyễn Thị A" hoặc "Đầu mối Phòng CTSV". */
  recipientLabel: string
  /** Ưu tiên người liên hệ lúc gửi (1 = chính); null với đầu mối trường. */
  contactPriority: number | null
  authorizedByName: string | null
  /** Hết thời hạn phản hồi mà chưa có recipientAck (FR-38). */
  isResponseOverdue: boolean
}

export interface SurveyResultView
  extends Pick<SurveyResult, "resultId" | "surveyId" | "score" | "status" | "createdAt"> {
  surveyTitle: string
  surveyVersion: string
  /** Nhãn tham khảo theo scoringRules; null khi chưa đủ dữ liệu. */
  bandLabel: string | null
}

export interface RequestDetail extends SupportRequest {
  student: StudentDetailForCounselor
  assignee: CounselorSummary | null
  severityDecidedByCounselor: CounselorSummary | null
  shift: DutyShift | null
  updates: RequestUpdateView[]
  actions: RequestActionView[]
  handovers: RequestHandoverView[]
  callLogs: CallLogView[]
  alerts: EmergencyAlertView[]
  latestSurvey: SurveyResultView | null
  profile: Pick<SupportProfile, "profileId" | "status" | "summary"> | null
}

// ----------------------------- Lịch hẹn ------------------------------

export interface AppointmentListItem
  extends Pick<
    Appointment,
    | "appointmentId"
    | "status"
    | "profileId"
    | "availabilityId"
    | "rescheduleNote"
    | "cancelledReason"
    | "cancelledAt"
    | "confirmedAt"
    | "createdAt"
  > {
  startTime: ISODateTime
  endTime: ISODateTime
  location?: string | null
  reason?: string | null
  student: StudentSummary
  counselor: CounselorSummary
  substitute: CounselorSummary | null
  /** Người đang đăng nhập là chuyên viên thay buổi (US17). */
  isSubstituteForMe: boolean
  cancelledByRole: UserRole | null
  /** Có phiên tham vấn đã ghi chưa (FR-23). */
  sessionId: ID | null
  /** Buổi COMPLETED nhưng chưa ghi phiên. */
  needsSessionNote: boolean
}

/** US17: chỉ phần thông tin cần thiết cho buổi hẹn. */
export interface SubstituteAppointmentView {
  appointment: AppointmentListItem
  profileSummary: string | null
  lastSharedInstructions: string | null
  accessLoggedAt: ISODateTime
}

export interface CounselingSessionDetail extends CounselingSession {
  versions: (SessionNoteVersion & { editor: CounselorSummary })[]
  latest: SessionNoteVersion & { editor: CounselorSummary }
}

export interface AvailabilitySlotView {
  availabilityId: ID
  counselorId: ID
  startTime: ISODateTime
  endTime: ISODateTime
  /** Suy ra từ Appointments PENDING/CONFIRMED (IsBooked đã bỏ khỏi DB). */
  isBooked: boolean
  appointmentId: ID | null
}

// ----------------------------- Hồ sơ hỗ trợ --------------------------

export interface ProfileListItem
  extends Pick<SupportProfile, "profileId" | "status" | "receivedDate" | "summary"> {
  student: StudentSummary
  assignedCounselor: CounselorSummary
  lastSupportAt: ISODateTime | null
  nextFollowUpDate: ISODate | null
  openRequestCount: number
}

export interface ProfileDetail extends SupportProfile {
  student: StudentDetailForCounselor
  assignedCounselor: CounselorSummary
  assignments: (ProfileAssignment & { from: CounselorSummary | null; to: CounselorSummary })[]
  plans: (SupportPlan & { editor: CounselorSummary })[]
  sessions: CounselingSessionDetail[]
  requests: RequestListItem[]
  surveyResults: SurveyResultView[]
}

// ----------------------------- Ca trực & cấu hình --------------------

export interface CurrentShiftView {
  shift: DutyShift | null
  primary: CounselorSummary | null
  backup: CounselorSummary | null
  myRole: ShiftRole
  isWithinServiceHours: boolean
}

export interface CounselorRuntimeConfig {
  config: SystemConfig
  serviceHours: ServiceHour[]
}

// ----------------------------- Nhãn hiển thị phụ ---------------------

export type QueueSection = "sos_pending" | "need_recontact" | "mine_active" | "normal_pending" | "closed"

export interface QueueCounters {
  sosPending: number
  overdue: number
  needRecontact: number
  mineActive: number
  normalPending: number
}
