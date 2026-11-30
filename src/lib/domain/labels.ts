import type {
  AppointmentStatus,
  CallResult,
  DeliveryStatus,
  IssueGroup,
  ProfileStatus,
  ReportType,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  UserRole,
  UserStatus,
} from "@/types"

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: "Chờ tiếp nhận",
  ACKNOWLEDGED: "Đã tiếp nhận",
  IN_PROGRESS: "Đang xử lý",
  NEED_RECONTACT: "Cần liên hệ lại", // BR-07: không phải kết luận tình trạng
  OVERDUE: "Quá hạn",
  CLOSED: "Đã kết thúc",
}

export const REQUEST_SOURCE_LABEL: Record<RequestSource, string> = {
  STUDENT_SOS: "SOS",
  COUNSELOR_INITIATED: "Chuyên viên khởi tạo",
  NORMAL: "Yêu cầu hỗ trợ",
}

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  NORMAL: "Lịch thông thường",
  PRIORITY: "Ưu tiên liên hệ sớm",
  EMERGENCY: "Quy trình khẩn cấp",
}

export const ISSUE_GROUP_LABEL: Record<IssueGroup, string> = {
  ACADEMIC: "Học tập",
  RELATIONSHIP: "Quan hệ",
  FINANCIAL: "Tài chính",
  OTHER: "Khó khăn khác",
}

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  RESCHEDULE_REQUESTED: "Đề nghị đổi lịch",
  CANCELLED: "Đã hủy",
  COMPLETED: "Hoàn thành",
  NO_SHOW: "Vắng mặt",
  EXPIRED: "Hết hạn xác nhận",
}

export const CALL_RESULT_LABEL: Record<CallResult, string> = {
  ANSWERED: "Bắt máy",
  NO_ANSWER: "Không bắt máy",
  BUSY: "Máy bận",
  WRONG_NUMBER: "Sai số",
  OTHER: "Khác",
}

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  PENDING: "Đang chờ gửi",
  DELIVERED: "Đã giao FCM",
  FAILED: "Gửi lỗi",
  CANCELLED: "Đã hủy (thu hồi quyền)",
  BLOCKED: "Bị chặn (không còn quyền)",
}

export const PROFILE_STATUS_LABEL: Record<ProfileStatus, string> = {
  IN_PROGRESS: "Đang hỗ trợ",
  CLOSED: "Đã kết thúc",
}

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  EMERGENCY_ALERTS: "Cảnh báo khẩn cấp",
  SUPPORT_DEMAND: "Nhu cầu hỗ trợ",
  APPOINTMENTS: "Lịch hẹn",
  ACTIVE_PROFILES: "Hồ sơ đang theo dõi",
}

// ----------------------------- Quản trị ------------------------------

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  STUDENT: "Sinh viên",
  COUNSELOR: "Chuyên viên",
  ADMIN: "Quản trị viên",
  CONTACT: "Người liên hệ",
}

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  PENDING: "Chờ kích hoạt",
  ACTIVE: "Hoạt động",
  LOCKED: "Bị khóa",
  SUSPENDED: "Tạm ngưng",
}

/** System_Logs.Action là varchar; chuỗi lạ hiển thị nguyên văn. */
export const LOG_ACTION_LABEL: Record<string, string> = {
  LOGIN: "Đăng nhập",
  VIEW_PROFILE: "Xem",
  UPDATE_SESSION_NOTE: "Sửa",
  EXPORT_REPORT: "Xuất",
  SEND_ALERT: "Gửi cảnh báo",
  AUTHORIZE_EXCEPTION: "Duyệt chia sẻ ngoại lệ",
  ESCALATE_BACKUP: "Leo thang dự phòng",
  ESCALATE_OVERDUE: "Leo thang quá hạn",
  UPDATE_CONFIG: "Sửa cấu hình",
  UPSERT_SHIFT: "Lưu ca trực",
  CREATE_ACCOUNT: "Tạo tài khoản",
  ACTIVATE_ACCOUNT: "Kích hoạt",
  REJECT_ACCOUNT: "Từ chối",
  LOCK_ACCOUNT: "Khóa",
  UNLOCK_ACCOUNT: "Mở khóa",
  SURVEY_CREATE: "Tạo bộ khảo sát",
  SURVEY_APPROVE: "Phê duyệt khảo sát",
  SURVEY_ACTIVATE: "Kích hoạt phiên bản",
  SURVEY_SUBMIT: "Nộp khảo sát",
  ACKNOWLEDGE_SUPPORT_REQUEST: "Tiếp nhận yêu cầu hỗ trợ",
  SYSTEM_EXPIRE_APPOINTMENT: "Tự động hết hạn lịch hẹn",
}

export const LOG_ENTITY_LABEL: Record<string, string> = {
  SupportProfile: "Hồ sơ hỗ trợ",
  SupportRequest: "Sự kiện hỗ trợ",
  CounselingSession: "Phiên tham vấn",
  ReportExport: "Báo cáo",
  EmergencyAlert: "Cảnh báo khẩn cấp",
  SystemConfig: "Cấu hình vận hành",
  DutyShift: "Ca trực",
  User: "Tài khoản",
  Surveys: "Bộ khảo sát",
  Survey_Results: "Kết quả khảo sát",
}

/** Mã lỗi FCM -> lý do dễ hiểu cho quản trị viên. */
export const FCM_ERROR_LABEL: Record<string, string> = {
  "messaging/registration-token-not-registered": "Thiết bị chưa đăng ký hoặc token hết hạn",
  "messaging/invalid-registration-token": "Token thiết bị không hợp lệ",
  "messaging/message-rate-exceeded": "Vượt giới hạn gửi của FCM",
}
