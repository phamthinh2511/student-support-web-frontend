// =====================================================================
// Enums - khớp 1:1 với schema DBML v2.
// Dùng "const object + union type" thay cho TS `enum` để:
//  - tương thích isolatedModules / tree-shaking,
//  - so sánh trực tiếp với chuỗi JSON từ API,
//  - dùng được cho z.enum(Object.values(...)) khi validate form.
// =====================================================================

type ValueOf<T> = T[keyof T]

export const UserRole = {
  STUDENT: "STUDENT",
  COUNSELOR: "COUNSELOR",
  ADMIN: "ADMIN",
  CONTACT: "CONTACT",
} as const
export type UserRole = ValueOf<typeof UserRole>

export const UserStatus = {
  PENDING: "PENDING",
  ACTIVE: "ACTIVE",
  LOCKED: "LOCKED",
  SUSPENDED: "SUSPENDED",
} as const
export type UserStatus = ValueOf<typeof UserStatus>

export const DevicePlatform = {
  ANDROID: "ANDROID",
  IOS: "IOS",
  WEB: "WEB",
} as const
export type DevicePlatform = ValueOf<typeof DevicePlatform>

export const ConsentScope = {
  DATA_PURPOSE: "DATA_PURPOSE",
  WORKING_HOURS: "WORKING_HOURS",
  PROFILE_VIEWERS: "PROFILE_VIEWERS",
  ALERT_CONDITIONS: "ALERT_CONDITIONS",
} as const
export type ConsentScope = ValueOf<typeof ConsentScope>

export const ConsentAction = {
  GRANTED: "GRANTED",
  REVOKED: "REVOKED",
} as const
export type ConsentAction = ValueOf<typeof ConsentAction>

export const AppointmentStatus = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  RESCHEDULE_REQUESTED: "RESCHEDULE_REQUESTED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
  NO_SHOW: "NO_SHOW",
  EXPIRED: "EXPIRED",
} as const
export type AppointmentStatus = ValueOf<typeof AppointmentStatus>

export const ProfileStatus = {
  IN_PROGRESS: "IN_PROGRESS",
  CLOSED: "CLOSED",
} as const
export type ProfileStatus = ValueOf<typeof ProfileStatus>

export const IssueGroup = {
  ACADEMIC: "ACADEMIC",
  RELATIONSHIP: "RELATIONSHIP",
  FINANCIAL: "FINANCIAL",
  OTHER: "OTHER",
} as const
export type IssueGroup = ValueOf<typeof IssueGroup>

export const RequestSource = {
  STUDENT_SOS: "STUDENT_SOS",
  COUNSELOR_INITIATED: "COUNSELOR_INITIATED",
  NORMAL: "NORMAL",
} as const
export type RequestSource = ValueOf<typeof RequestSource>

export const SeverityLevel = {
  NORMAL: "NORMAL",
  PRIORITY: "PRIORITY",
  EMERGENCY: "EMERGENCY",
} as const
export type SeverityLevel = ValueOf<typeof SeverityLevel>

export const RequestStatus = {
  PENDING: "PENDING",
  ACKNOWLEDGED: "ACKNOWLEDGED",
  IN_PROGRESS: "IN_PROGRESS",
  NEED_RECONTACT: "NEED_RECONTACT",
  OVERDUE: "OVERDUE",
  CLOSED: "CLOSED",
} as const
export type RequestStatus = ValueOf<typeof RequestStatus>

export const CallTarget = {
  STUDENT: "STUDENT",
  CONTACT: "CONTACT",
} as const
export type CallTarget = ValueOf<typeof CallTarget>

export const CallResult = {
  ANSWERED: "ANSWERED",
  NO_ANSWER: "NO_ANSWER",
  BUSY: "BUSY",
  WRONG_NUMBER: "WRONG_NUMBER",
  OTHER: "OTHER",
} as const
export type CallResult = ValueOf<typeof CallResult>

export const SharingBasis = {
  CONSENT: "CONSENT",
  EXCEPTION: "EXCEPTION",
} as const
export type SharingBasis = ValueOf<typeof SharingBasis>

export const RecipientType = {
  CONTACT: "CONTACT",
  SCHOOL_FOCAL_POINT: "SCHOOL_FOCAL_POINT",
} as const
export type RecipientType = ValueOf<typeof RecipientType>

export const DeliveryStatus = {
  PENDING: "PENDING",
  DELIVERED: "DELIVERED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  BLOCKED: "BLOCKED",
} as const
export type DeliveryStatus = ValueOf<typeof DeliveryStatus>

export const NotificationType = {
  SOS_INTERNAL: "SOS_INTERNAL",
  BACKUP_ESCALATION: "BACKUP_ESCALATION",
  OVERDUE_ESCALATION: "OVERDUE_ESCALATION",
  CONTACT_ALERT: "CONTACT_ALERT",
  APPOINTMENT: "APPOINTMENT",
  RECONTACT_REMINDER: "RECONTACT_REMINDER",
} as const
export type NotificationType = ValueOf<typeof NotificationType>

export const NotificationStatus = {
  PENDING: "PENDING",
  SENT: "SENT",
  DELIVERED: "DELIVERED",
  FAILED: "FAILED",
} as const
export type NotificationStatus = ValueOf<typeof NotificationStatus>

export const SurveyResultStatus = {
  COMPLETE: "COMPLETE",
  INCOMPLETE: "INCOMPLETE",
} as const
export type SurveyResultStatus = ValueOf<typeof SurveyResultStatus>

export const ReportType = {
  SUPPORT_DEMAND: "SUPPORT_DEMAND",
  APPOINTMENTS: "APPOINTMENTS",
  EMERGENCY_ALERTS: "EMERGENCY_ALERTS",
  ACTIVE_PROFILES: "ACTIVE_PROFILES",
} as const
export type ReportType = ValueOf<typeof ReportType>

export const LogResult = {
  SUCCESS: "SUCCESS",
  DENIED: "DENIED",
} as const
export type LogResult = ValueOf<typeof LogResult>

export const NotifyMethod = {
  PUSH: "PUSH",
  EMAIL: "EMAIL",
} as const
export type NotifyMethod = ValueOf<typeof NotifyMethod>

/**
 * Request_Actions.ActionType là varchar trong DB. FE định nghĩa tập giá trị
 * đã biết để render timeline, nhưng vẫn chấp nhận chuỗi lạ từ BE
 * (`string & {}` giữ được autocomplete).
 */
export const RequestActionType = {
  ACKNOWLEDGED: "ACKNOWLEDGED",
  SEVERITY_SET: "SEVERITY_SET",
  INTERNAL_NOTE: "INTERNAL_NOTE",
  CALL_LOGGED: "CALL_LOGGED",
  ALERT_CREATED: "ALERT_CREATED",
  PARALLEL_UNIT_CONTACTED: "PARALLEL_UNIT_CONTACTED", // BR-08
  TRANSFERRED: "TRANSFERRED", // FR-16
  HANDOVER: "HANDOVER", // FR-42
  FALSE_SOS_MARKED: "FALSE_SOS_MARKED", // FR-40
  CORRECTION_SENT: "CORRECTION_SENT", // FR-40
  CLOSED: "CLOSED",
} as const
export type RequestActionType = ValueOf<typeof RequestActionType> | (string & {})

/** Mức trực của chuyên viên đang đăng nhập so với ca hiện tại (US30). */
export const ShiftRole = {
  PRIMARY: "PRIMARY",
  BACKUP: "BACKUP",
  OFF_DUTY: "OFF_DUTY",
} as const
export type ShiftRole = ValueOf<typeof ShiftRole>
