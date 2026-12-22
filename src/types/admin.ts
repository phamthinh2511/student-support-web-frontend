// =====================================================================
// API contracts cho phía QUẢN TRỊ VIÊN (/admin/*).
// Quản trị viên không đọc nội dung tham vấn, không sửa đánh giá và không
// gửi cảnh báo thay chuyên viên: các view ở đây chỉ chứa dữ liệu vận hành.
// =====================================================================

import type {
  DutyShift,
  ID,
  ISODate,
  ISODateTime,
  ServiceHour,
  SystemConfig,
  TimeOfDay,
} from "./entities"
import type { DeliveryStatus, LogResult, NotifyMethod, RecipientType, UserRole, UserStatus } from "./enums"
import type { CounselorSummary } from "./view-models"

// ----------------------------- Tài khoản -----------------------------

export interface AdminUserListItem {
  userId: ID
  username: string
  /** Lấy từ hồ sơ tương ứng (sinh viên / chuyên viên / người liên hệ). */
  fullName: string
  avatarUrl?: string | null
  role: UserRole
  status: UserStatus
  createdAt: ISODateTime
}

export interface LinkedStudentSummary {
  studentId: ID
  studentCode: string
  fullName: string
  priority: number
  relationship: string | null
  isVerified: boolean
  alertPermission: boolean
}

export interface AdminUserDetail {
  userId: ID
  username: string
  fullName: string | null
  avatarUrl?: string | null
  role: UserRole
  status: UserStatus
  createdAt: ISODateTime
  updatedAt: ISODateTime | null
  deletedAt: ISODateTime | null
  // COUNSELOR
  specialization?: string | null
  internalPhone?: string | null
  averageRating?: number | null
  ratingCount?: number | null
  // STUDENT
  studentCode?: string | null
  email?: string | null
  personalEmail?: string | null
  isEmailVerified?: boolean | null
  phoneNumber?: string | null
  isPhoneVerified?: boolean | null
  dateOfBirth?: string | null
  gender?: string | null
  university?: string | null
  faculty?: string | null
  major?: string | null
  admissionYear?: number | null
  currentAddress?: string | null
  // CONTACT
  linkedStudents?: LinkedStudentSummary[]
}

export interface AdminUserQuery {
  q?: string
  role?: UserRole
  status?: UserStatus
  page?: number
  size?: number
}

/** POST /admin/counselors - tạo tài khoản chuyên viên theo phân công đã duyệt. */
export interface CreateCounselorRequest {
  username: string
  fullName: string
  specialization: string | null
  internalPhone: string | null
}

/** PATCH /admin/users/:id/status */
export interface SetUserStatusRequest {
  status: Extract<UserStatus, "ACTIVE" | "LOCKED">
}

// ----------------------------- Lịch trực -----------------------------

export interface DutyShiftView extends DutyShift {
  primary: CounselorSummary
  backup: CounselorSummary
  primaryInactive?: boolean
  backupInactive?: boolean
}

/** PUT /admin/shifts (shiftId có = sửa, không có = tạo). Lỗi nghiệp vụ -> SHIFT_INVALID (US30). */
export interface UpsertShiftRequest {
  shiftId?: ID
  shiftDate: ISODate
  /** "HH:mm" theo giờ địa phương. */
  startTime: string
  endTime: string
  primaryCounselorId: ID
  backupCounselorId: ID
}

// ----------------------------- Cấu hình ------------------------------

export interface AdminConfigView {
  config: SystemConfig
  serviceHours: ServiceHour[]
}

/** PUT /admin/config (FR-44: đổi cấu hình không cần sửa code). */
export interface UpdateConfigRequest {
  unitName: string | null
  emergencyPhone: string | null
  notiMethod: NotifyMethod
  sessionDurationMinutes: number
  backupEscalationMinutes: number
  overdueMinutes: number
  contactResponseDeadlineMinutes: number
  minAggregationThreshold: number
  /** Ngày không có trong danh sách = không phục vụ. */
  serviceHours: { dayOfWeek: ServiceHour["dayOfWeek"]; openTime: TimeOfDay; closeTime: TimeOfDay }[]
}

// ----------------------------- Nhật ký & lỗi gửi ---------------------

export interface SystemLogView {
  logId: ID
  createdAt: ISODateTime
  /** null = hệ thống tự thực hiện (leo thang, nhắc việc…). */
  username: string | null
  role?: UserRole | null
  action: string
  targetEntity: string | null
  /** Mã hiển thị của đối tượng (vd mã sự kiện), không chứa nội dung. */
  targetCode: string | null
  result: LogResult
  ipAddress?: string | null
}

export interface SystemLogQuery {
  username?: string
  action?: string
  result?: LogResult
  /** "YYYY-MM-DD", tính từ 00:00 giờ địa phương. */
  from?: ISODate
  /** "YYYY-MM-DD", tính hết ngày địa phương. */
  to?: ISODate
  page?: number
  size?: number
}

export interface FailedAlertView {
  alertId: ID
  createdAt: ISODateTime
  requestId: ID
  requestCode: string
  recipientType: RecipientType
  /** "Phạm Thị Hồng" hoặc "Đầu mối Phòng CTSV". */
  recipientName: string
  contactPriority: 1 | 2 | null
  deliveryStatus: Extract<DeliveryStatus, "FAILED" | "BLOCKED" | "CANCELLED">
  /** Mã lỗi FCM nếu có, vd messaging/registration-token-not-registered. */
  errorCode: string | null
  /** Đã có cuộc gọi tới người nhận này sau khi gửi lỗi (FR-38). */
  calledAfterFailure: boolean
}
