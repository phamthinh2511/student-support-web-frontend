// =====================================================================
// Entities - hình dạng bản ghi như API trả về (camelCase, thời gian ISO-8601).
// Ánh xạ từ bảng DBML v2. Các cột chỉ có ý nghĩa ở BE (PasswordHash,
// CodeHash, TokenHash, FCMToken...) KHÔNG xuất hiện ở FE.
// =====================================================================

import type {
  AppointmentStatus,
  CallResult,
  CallTarget,
  ConsentAction,
  ConsentScope,
  DeliveryStatus,
  IssueGroup,
  LogResult,
  NotificationStatus,
  NotificationType,
  NotifyMethod,
  ProfileStatus,
  RecipientType,
  ReportType,
  RequestActionType,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  SharingBasis,
  SurveyResultStatus,
  UserRole,
  UserStatus,
} from "./enums"

/** Chuỗi ISO-8601 có timezone, vd "2026-10-12T08:30:00.000Z". */
export type ISODateTime = string
/** Ngày thuần "YYYY-MM-DD". */
export type ISODate = string
/** Giờ thuần "HH:mm:ss". */
export type TimeOfDay = string

export type ID = number

interface Timestamps {
  createdAt: ISODateTime
  updatedAt: ISODateTime | null
}

/** Xóa mềm: chỉ BE dùng để lưu trữ; FE không có nút xóa (BR-10, NFR-09). */
interface SoftDelete {
  deletedAt: ISODateTime | null
}

// ----------------------- NHÓM 1: NGƯỜI DÙNG --------------------------

export interface User extends Timestamps, SoftDelete {
  userId: ID
  username: string
  role: UserRole
  status: UserStatus
}

export interface Student extends Timestamps, SoftDelete {
  studentId: ID
  studentCode: string
  fullName: string
  phoneNumber: string | null
  isPhoneVerified: boolean
  email: string
  isEmailVerified: boolean
  dateOfBirth: ISODate | null
  gender: string | null
  university: string | null
  faculty: string | null
  major: string | null
  admissionYear: number | null
  currentAddress: string | null
}

export interface Counselor extends Timestamps {
  counselorId: ID
  fullName: string
  specialization: string | null
  internalPhone: string | null
}

export interface EmergencyContact extends Timestamps, SoftDelete {
  contactId: ID
  studentId: ID
  userId: ID
  priority: 1 | 2
  fullName: string
  relationship: string | null
  phoneNumber: string
  isVerified: boolean
  alertPermission: boolean
}

export interface StudentConsent {
  consentId: ID
  studentId: ID
  scopeType: ConsentScope
  action: ConsentAction
  policyVersion: string | null
  consentedAt: ISODateTime
}

export interface ConsentHistoryEntry {
  consentId: ID
  contactId: ID
  studentId: ID
  action: ConsentAction
  actionBy: ID
  createdAt: ISODateTime
}

// ------------------------- NHÓM 2: THAM VẤN --------------------------

export interface CounselorAvailability extends Timestamps, SoftDelete {
  availabilityId: ID
  counselorId: ID
  startTime: ISODateTime
  endTime: ISODateTime
}

export interface Appointment extends Timestamps, SoftDelete {
  appointmentId: ID
  studentId: ID
  counselorId: ID
  substituteCounselorId: ID | null
  availabilityId: ID
  profileId: ID | null
  status: AppointmentStatus
  rescheduleNote: string | null
  cancelledReason: string | null
  confirmedBy: ID | null
  confirmedAt: ISODateTime | null
  cancelledBy: ID | null
  cancelledAt: ISODateTime | null
}

export interface CounselingSession {
  sessionId: ID
  appointmentId: ID
  profileId: ID
  sessionTime: ISODateTime
  createdBy: ID
  createdAt: ISODateTime
}

/** Mỗi lần sửa tạo một version mới, không ghi đè (US16, FR-25). */
export interface SessionNoteVersion {
  versionId: ID
  sessionId: ID
  version: number
  /** Chỉ chuyên viên (BR-11, FR-24). */
  content: string | null
  /** Chỉ chuyên viên. */
  assessment: string | null
  /** Phần duy nhất sinh viên được xem (US18). */
  sharedInstructions: string | null
  nextAppointmentDate: ISODateTime | null
  editedBy: ID
  editedAt: ISODateTime
}

// ------------------------ NHÓM 3: HỒ SƠ & KHẢO SÁT -------------------

export interface SupportProfile extends Timestamps {
  profileId: ID
  studentId: ID
  assignedCounselorId: ID
  receivedDate: ISODate
  status: ProfileStatus
  summary: string | null
}

export interface ProfileAssignment {
  assignmentId: ID
  profileId: ID
  fromCounselorId: ID | null
  toCounselorId: ID
  assignedBy: ID
  assignedAt: ISODateTime
}

export interface SupportPlan {
  planId: ID
  profileId: ID
  version: number
  plan: string | null
  nextFollowUpDate: ISODate | null
  referralResult: string | null
  updatedBy: ID
  updatedAt: ISODateTime
}

export interface SurveyQuestionOption {
  value: string
  label: string
  score: number
}

export interface SurveyQuestion {
  id: string
  text: string
  required: boolean
  options: SurveyQuestionOption[]
}

export interface SurveyScoringRules {
  /** Ngưỡng chỉ để tham khảo - KHÔNG kích hoạt cảnh báo (BR-03, US13). */
  bands: { min: number; max: number; label: string }[]
}

export interface Survey extends Timestamps, SoftDelete {
  surveyId: ID
  title: string
  source: string | null
  version: string
  questions: SurveyQuestion[]
  scoringRules: SurveyScoringRules
  createdBy: ID
  isApproved: boolean
  approvedBy: ID | null
  approvedAt: ISODateTime | null
  isActiveVersion: boolean
}

export interface SurveyResult extends Timestamps, SoftDelete {
  resultId: ID
  studentId: ID
  surveyId: ID
  /** null khi phiếu thiếu câu bắt buộc (FR-13). */
  score: number | null
  responses: Record<string, string>
  status: SurveyResultStatus
}

// ------------------------- NHÓM 4: CA TRỰC & CẤU HÌNH -----------------

export interface DutyShift {
  shiftId: ID
  shiftDate: ISODate
  startTime: ISODateTime
  endTime: ISODateTime
  primaryCounselorId: ID
  backupCounselorId: ID
  escalationContactId: ID | null
  createdAt: ISODateTime
}

export interface ServiceHour {
  serviceHourId: ID
  /** 1 = Thứ hai ... 7 = Chủ nhật */
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7
  openTime: TimeOfDay
  closeTime: TimeOfDay
}

/** Phần cấu hình chuyên viên được đọc (không có thông tin bí mật FCM). */
export interface SystemConfig {
  configId: ID
  unitName: string | null
  emergencyPhone: string | null
  notiMethod: NotifyMethod | null
  sessionDurationMinutes: number
  backupEscalationMinutes: number
  overdueMinutes: number
  contactResponseDeadlineMinutes: number
  minAggregationThreshold: number
  updatedAt: ISODateTime | null
}

// ---------------------- NHÓM 5: SỰ KIỆN HỖ TRỢ / SOS ------------------

export interface SupportRequest extends Timestamps, SoftDelete {
  requestId: ID
  requestCode: string
  /** Chống gửi lặp SOS (FR-30, NFR-07). */
  idempotencyKey: string | null
  profileId: ID | null
  studentId: ID
  source: RequestSource
  createdBy: ID
  assignedTo: ID | null
  shiftId: ID | null
  issueGroup: IssueGroup | null
  description: string | null
  contactPhone: string | null
  latitude?: number | null
  longitude?: number | null
  isOutOfHours: boolean
  severityLevel: SeverityLevel | null
  severityDecidedBy: ID | null
  severityDecidedAt: ISODateTime | null
  status: RequestStatus
  acknowledgedAt: ISODateTime | null
  backupNotifiedAt: ISODateTime | null
  escalatedToSupervisorAt: ISODateTime | null
  verifyResult: string | null
  isFalseSOS: boolean
  falseSOSReason: string | null
  falseSOSMarkedBy: ID | null
  falseSOSMarkedAt: ISODateTime | null
  resolutionNote: string | null
  closedBy: ID | null
  closedAt: ISODateTime | null
}

/** Thông tin bổ sung (sinh viên - FR-31, hoặc chuyên viên). */
export interface RequestUpdate {
  updateId: ID
  requestId: ID
  content: string
  createdBy: ID
  createdAt: ISODateTime
}

/** Hành động / ghi chú nội bộ của chuyên viên - sinh viên không thấy. */
export interface RequestAction {
  actionId: ID
  requestId: ID
  actionType: RequestActionType
  note: string | null
  performedBy: ID
  performedAt: ISODateTime
}

export interface RequestHandover {
  handoverId: ID
  requestId: ID
  fromCounselorId: ID
  toCounselorId: ID
  note: string | null
  handoverAt: ISODateTime
}

export interface CallLog {
  callId: ID
  requestId: ID
  targetType: CallTarget
  /** Bắt buộc khi targetType = CONTACT. */
  contactId: ID | null
  calledBy: ID
  calledAt: ISODateTime
  result: CallResult
  note: string | null
}

export interface EmergencyAlert extends Timestamps, SoftDelete {
  alertId: ID
  requestId: ID
  recipientType: RecipientType
  contactId: ID | null
  alternateRecipientReason: string | null
  sharingBasis: SharingBasis
  usedSchoolFallback: boolean
  exceptionReason: string | null
  exceptionBasis: string | null
  exceptionScope: string | null
  /** ADMIN, bắt buộc khi sharingBasis = EXCEPTION. */
  authorizedBy: ID | null
  authorizedAt: ISODateTime | null
  /** Trạng thái giao FCM - độc lập với phản hồi người nhận (FR-37). */
  deliveryStatus: DeliveryStatus
  sentAt: ISODateTime | null
  expiresAt: ISODateTime | null
  /** Phản hồi của người nhận trên cổng (FR-36). */
  recipientAck: ISODateTime | null
  canHelp: boolean | null
  createdBy: ID
}

export interface Notification {
  notificationId: ID
  recipientUserId: ID
  requestId: ID | null
  alertId: ID | null
  type: NotificationType
  status: NotificationStatus
  errorCode: string | null
  createdAt: ISODateTime
  sentAt: ISODateTime | null
  deliveredAt: ISODateTime | null
}

// ------------------------ NHÓM 6: BÁO CÁO & NHẬT KÝ -------------------

export interface ReportExport {
  exportId: ID
  userId: ID
  reportType: ReportType
  periodFrom: ISODate
  periodTo: ISODate
  format: "VIEW" | "PDF"
  createdAt: ISODateTime
}

export interface SystemLog {
  logId: ID
  userId: ID | null
  action: string
  targetEntity: string | null
  targetEntityId: ID | null
  result: LogResult
  ipAddress: string | null
  createdAt: ISODateTime
}
