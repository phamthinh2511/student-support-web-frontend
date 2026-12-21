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
  DELIVERED: "Đã gửi tới thiết bị",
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
  SURVEY_UPDATE: "Cập nhật bản nháp khảo sát",
  SURVEY_DELETE: "Xóa bộ khảo sát",
  SURVEY_APPROVE: "Phê duyệt khảo sát",
  SURVEY_ACTIVATE: "Kích hoạt phiên bản",
  SURVEY_DEACTIVATE: "Tắt kích hoạt khảo sát",
  SURVEY_SUBMIT: "Nộp khảo sát",
  SURVEY_RESULT_VIEW: "Xem kết quả khảo sát sinh viên",
  ACKNOWLEDGE_SUPPORT_REQUEST: "Tiếp nhận yêu cầu hỗ trợ",
  CLOSE_SUPPORT_REQUEST: "Hoàn tất yêu cầu hỗ trợ",
  SCHEDULE_FROM_SUPPORT_REQUEST: "Đặt lịch từ yêu cầu hỗ trợ",
  SUPPORT_REQUEST_FCM_SENT: "Gửi thông báo yêu cầu hỗ trợ thành công",
  SUPPORT_REQUEST_FCM_FAILED: "Gửi thông báo yêu cầu hỗ trợ thất bại",
  RATING_SUBMIT: "Sinh viên đánh giá chuyên viên",
  USER_AVATAR_UPDATE: "Cập nhật ảnh đại diện",
  USER_AVATAR_DELETE: "Xóa ảnh đại diện",
  SYSTEM_EXPIRE_APPOINTMENT: "Tự động hết hạn lịch hẹn",
  // Mã thao tác BE đang ghi (System_Logs.Action)
  STAFF_LOGIN: "Đăng nhập (nhân viên)",
  STUDENT_LOGIN: "Đăng nhập (sinh viên)",
  CONTACT_LOGIN: "Đăng nhập (người liên hệ)",
  LOGOUT: "Đăng xuất",
  TOKEN_REFRESH: "Làm mới phiên",
  CHANGE_PASSWORD: "Đổi mật khẩu",
  ACCESS_DENIED: "Truy cập bị chặn",
  STUDENT_REGISTER: "Sinh viên đăng ký",
  STUDENT_VERIFY_EMAIL: "Xác minh email sinh viên",
  CONTACT_REGISTER: "Người liên hệ đăng ký",
  ADMIN_CREATE_STAFF: "Tạo tài khoản nhân viên",
  ADMIN_CHANGE_STATUS: "Đổi trạng thái tài khoản",
  ADMIN_DELETE_USER: "Xóa tài khoản",
  ADMIN_RESET_PASSWORD: "Đặt lại mật khẩu",
  ADMIN_VIEW_USER: "Xem tài khoản",
  STUDENT_PROFILE_VIEW: "Xem hồ sơ sinh viên",
  STUDENT_PROFILE_UPDATE: "Sửa hồ sơ sinh viên",
  CONSENT_GRANT: "Đồng ý chia sẻ",
  CONTACT_INVITE: "Mời người liên hệ",
  CONTACT_INVITE_ACCEPT: "Chấp nhận lời mời",
  CONTACT_INVITE_NEW_CODE: "Cấp lại mã mời",
  CONTACT_INVITE_REVOKE: "Thu hồi lời mời",
  CONTACT_ALERT_GRANT: "Cấp quyền nhận cảnh báo",
  CONTACT_ALERT_REVOKE: "Thu hồi quyền nhận cảnh báo",
  TRIGGER_SOS: "Gửi SOS",
  ACKNOWLEDGE_SOS: "Tiếp nhận SOS",
  SYSTEM_SOS_BACKUP_NOTIFIED: "Tự động báo dự phòng SOS",
  CREATE_SUPPORT_PROFILE: "Tạo hồ sơ hỗ trợ",
  UPDATE_PROFILE_STATUS: "Đổi trạng thái hồ sơ",
  UPDATE_PROFILE_SUMMARY: "Sửa tóm tắt hồ sơ",
  STUDENT_BOOK_APPOINTMENT: "Đặt lịch tham vấn",
  STUDENT_CANCEL_APPOINTMENT: "Sinh viên hủy lịch",
  STUDENT_RESCHEDULE_APPOINTMENT: "Sinh viên đề nghị đổi lịch",
  COUNSELOR_CREATE_AVAILABILITY: "Tạo lịch làm việc",
  COUNSELOR_DELETE_AVAILABILITY: "Xóa suất làm việc",
  COUNSELOR_CONFIRM_APPOINTMENT: "Xác nhận lịch hẹn",
  COUNSELOR_KEEP_APPOINTMENT: "Giữ lịch hẹn",
  COUNSELOR_CANCEL_APPOINTMENT: "Chuyên viên hủy lịch",
  COUNSELOR_MARK_NO_SHOW: "Đánh dấu vắng mặt",
  COUNSELOR_SAVE_SESSION_NOTE: "Lưu ghi chú phiên",
  FCM_TOKEN_PRUNED: "Dọn token thiết bị hết hạn",
  ADD_SOS_NOTE: "Sinh viên bổ sung thông tin SOS",
  CANCEL_SOS: "Sinh viên hủy SOS",
  CANCEL_SOS_MISCLICK: "Sinh viên báo SOS bấm nhầm",
  VIEW_SOS_DETAIL: "Xem chi tiết SOS",
  LOG_SOS_CALL: "Ghi kết quả gọi sinh viên",
  HANDOVER_SOS: "Bàn giao sự kiện SOS",
  MARK_FALSE_SOS: "Đánh dấu SOS bấm nhầm",
  CLOSE_SOS: "Kết thúc sự kiện SOS",
  SYSTEM_SOS_OVERDUE_ESCALATED: "Hệ thống leo thang SOS quá hạn",
  CREATE_SUPPORT_REQUEST: "Sinh viên gửi yêu cầu hỗ trợ",
  CREATE_MANUAL_ALERT: "Gửi cảnh báo người liên hệ",
  CONTACT_ALERT_RESPOND: "Người liên hệ phản hồi cảnh báo",
  RESPOND_CONTACT_ALERT: "Chặn phản hồi cảnh báo không hợp lệ",
  ADMIN_AUTO_RELEASE_SOS: "Tự động trả SOS về hàng chờ (khóa tài khoản)",
  CONTACT_REMOVE: "Hủy liên kết người liên hệ",
  DELETE_SHIFT: "Xóa ca trực",
  PASSWORD_RESET_REQUEST: "Yêu cầu đặt lại mật khẩu",
  PASSWORD_RESET_VERIFY: "Xác minh mã đặt lại mật khẩu",
  PASSWORD_RESET_COMPLETE: "Hoàn tất đặt lại mật khẩu",
  SOS_MARKED_NEED_RECONTACT: "SOS chuyển cần liên hệ lại (cảnh báo gửi lỗi)",
  VIEW_CONTACT_ALERT: "Người liên hệ xem cảnh báo",
  SOS_ALERT_NO_ELIGIBLE_CONTACT: "SOS: không có người liên hệ đủ điều kiện",
  SOS_ALERT_BLOCKED_CONSENT: "SOS: cảnh báo bị chặn do chưa đồng ý",
  SOS_FCM_SENT: "Gửi thông báo SOS thành công",
  SOS_FCM_FAILED: "Gửi thông báo SOS thất bại",
  APPOINTMENT_FCM_SENT: "Gửi thông báo lịch hẹn thành công",
  APPOINTMENT_FCM_FAILED: "Gửi thông báo lịch hẹn thất bại",
  REGISTER_DEVICE_TOKEN: "Đăng ký thiết bị nhận thông báo",
  UNREGISTER_DEVICE_TOKEN: "Gỡ thiết bị nhận thông báo",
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
  Appointments: "Lịch hẹn",
  Counselor_Availability: "Lịch làm việc",
  Students: "Sinh viên",
  Student_Consents: "Đồng ý chia sẻ",
  Emergency_Contacts: "Người liên hệ",
  Users: "Tài khoản",
  Device_Tokens: "Thiết bị",
  Counselor_Ratings: "Đánh giá chuyên viên",
  User_Avatars: "Ảnh đại diện",
  Counseling_Sessions: "Phiên tham vấn",
  Support_Requests: "Yêu cầu hỗ trợ",
}

/** Mã lỗi FCM -> lý do dễ hiểu cho quản trị viên. */
export const FCM_ERROR_LABEL: Record<string, string> = {
  "messaging/registration-token-not-registered": "Thiết bị chưa đăng ký hoặc token hết hạn",
  "messaging/invalid-registration-token": "Token thiết bị không hợp lệ",
  "messaging/message-rate-exceeded": "Vượt giới hạn gửi của FCM",
}
