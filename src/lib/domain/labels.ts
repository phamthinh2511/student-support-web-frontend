import type {
  AppointmentStatus,
  CallResult,
  DeliveryStatus,
  IssueGroup,
  RequestSource,
  RequestStatus,
  SeverityLevel,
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
