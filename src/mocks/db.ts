// =====================================================================
// Mock "database" cho môi trường dev - bản ghi thô theo entity.
// Toàn bộ dữ liệu là GIẢ LẬP; số điện thoại dùng đầu số thử nghiệm 0900 (NFR-14).
//
// Người đăng nhập mặc định: chuyên viên #101 (Nguyễn Thị Lan) - trực chính ca hiện tại.
//
// BẢN ĐỒ EDGE-CASE
// Sự kiện (Support_Requests):
//  #1  SOS mới 1 phút           -> ON_TIME, đếm ngược 3'
//  #2  SOS 5 phút chưa tiếp nhận -> đã chuyển dự phòng (BACKUP_ESCALATED); NLH #2 chưa xác minh
//  #3  SOS 12 phút              -> OVERDUE, SV không có NLH hợp lệ -> đầu mối trường (US09)
//  #4  SOS NEED_RECONTACT       -> FCM lỗi + NLH quá hạn phản hồi, SV không bắt máy, có ghi chú nội bộ
//  #5  SOS ngoài giờ            -> bàn giao ca (US34), SV bổ sung thông tin, cảnh báo CANCELLED + BLOCKED do thu hồi quyền
//  #6  Chuyên viên khởi tạo     -> người nhận thay thế (FR-33) + chia sẻ ngoại lệ do ADMIN (FR-34)
//  #7  SOS bấm nhầm             -> CLOSED, isFalseSOS, đã gửi đính chính (FR-40)
//  #8  Yêu cầu thường chờ tiếp nhận, khảo sát "chưa đủ dữ liệu" (score = null)
//  #9  Yêu cầu thường mức PRIORITY, điểm khảo sát cao nhưng KHÔNG có cảnh báo (BR-03)
//  #10 Yêu cầu thường đã đóng
//  #11 Yêu cầu được chuyển từ chuyên viên khác (FR-16)
//  #12 SOS đã tiếp nhận nhưng CHƯA gọi SV -> không thể đóng (FR-54)
// Lịch hẹn: PENDING, CONFIRMED, CANCELLED (SV hủy / CV hủy), RESCHEDULE_REQUESTED,
//  COMPLETED có/không ghi phiên, NO_SHOW, CONFIRMED thay buổi (US17).
// =====================================================================

import type {
  Appointment,
  CallLog,
  ConsentHistoryEntry,
  Counselor,
  CounselingSession,
  CounselorAvailability,
  DutyShift,
  EmergencyAlert,
  EmergencyContact,
  Notification,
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
  Survey,
  SurveyResult,
  SystemConfig,
  SystemLog,
  User,
} from "@/types"
import {
  addMinutes,
  dateOnly,
  dayAt,
  hoursAgo,
  minutesAgo,
  minutesFromNow,
  todayPlusHours,
} from "./clock"

export const ME_COUNSELOR_ID = 101
export const ADMIN_USER_ID = 1

const created = (at: string) => ({ createdAt: at, updatedAt: null })
const alive = { deletedAt: null }

// ----------------------------- Users ---------------------------------

export const counselors: Counselor[] = [
  { counselorId: 101, fullName: "Nguyễn Thị Lan", specialization: "Tham vấn học đường", internalPhone: "0900000101", ...created(dayAt(-400, 8)) },
  { counselorId: 102, fullName: "Trần Minh Đức", specialization: "Can thiệp khủng hoảng", internalPhone: "0900000102", ...created(dayAt(-380, 8)) },
  { counselorId: 103, fullName: "Lê Hoàng Phúc", specialization: "Tham vấn gia đình", internalPhone: "0900000103", ...created(dayAt(-200, 8)) },
]

function student(
  id: number,
  code: string,
  fullName: string,
  faculty: string,
  extra: Partial<Student> = {},
): Student {
  return {
    studentId: id,
    studentCode: code,
    fullName,
    phoneNumber: `0900002${String(id).padStart(3, "0")}`,
    isPhoneVerified: true,
    email: `${code.toLowerCase()}@sv.truongmau.edu.vn`,
    isEmailVerified: true,
    dateOfBirth: "2005-03-15",
    gender: null,
    university: "Trường Đại học Mẫu",
    faculty,
    major: null,
    admissionYear: 2023,
    currentAddress: "Ký túc xá khu A",
    ...created(dayAt(-120, 9)),
    ...alive,
    ...extra,
  }
}

export const students: Student[] = [
  student(201, "SV23001", "Phạm Văn An", "Công nghệ thông tin"),
  student(202, "SV23002", "Hoàng Thị Bình", "Kinh tế"),
  student(203, "SV23003", "Vũ Quốc Cường", "Cơ khí", { currentAddress: null }),
  student(204, "SV23004", "Đỗ Minh Duy", "Ngôn ngữ Anh"),
  student(205, "SV24005", "Ngô Thu Hà", "Dược", { admissionYear: 2024 }),
  student(206, "SV22006", "Bùi Gia Huy", "Luật", { isPhoneVerified: false, admissionYear: 2022 }),
  student(207, "SV23007", "Đặng Mai Linh", "Kiến trúc"),
  student(208, "SV25008", "Trịnh Khánh Nam", "Công nghệ thông tin", { admissionYear: 2025 }),
]

function contact(
  contactId: number,
  studentId: number,
  priority: 1 | 2,
  fullName: string,
  relationship: string,
  flags: { isVerified: boolean; alertPermission: boolean },
): EmergencyContact {
  return {
    contactId,
    studentId,
    userId: 300 + contactId,
    priority,
    fullName,
    relationship,
    phoneNumber: `0900003${String(contactId).padStart(3, "0")}`,
    ...flags,
    ...created(dayAt(-100, 10)),
    ...alive,
  }
}

export const emergencyContacts: EmergencyContact[] = [
  contact(1, 201, 1, "Phạm Thị Hồng", "Mẹ", { isVerified: true, alertPermission: true }),
  contact(2, 201, 2, "Phạm Văn Hải", "Bố", { isVerified: true, alertPermission: true }),
  contact(3, 202, 1, "Hoàng Thị Cúc", "Chị gái", { isVerified: true, alertPermission: true }),
  // Chưa xác minh -> không được chọn làm người nhận (FR-06)
  contact(4, 202, 2, "Lý Thanh Tâm", "Bạn cùng phòng", { isVerified: false, alertPermission: false }),
  // SV đã thu hồi quyền tối qua (US07)
  contact(5, 204, 1, "Đỗ Thị Yến", "Mẹ", { isVerified: true, alertPermission: false }),
  contact(6, 204, 2, "Đỗ Văn Khoa", "Chú", { isVerified: true, alertPermission: true }),
  contact(7, 205, 1, "Ngô Văn Long", "Bố", { isVerified: true, alertPermission: true }),
  contact(8, 206, 1, "Bùi Gia Bảo", "Anh trai", { isVerified: true, alertPermission: true }),
  // 203, 207, 208: không có người liên hệ hợp lệ
]

export const consentHistory: ConsentHistoryEntry[] = [
  { consentId: 1, contactId: 5, studentId: 204, action: "GRANTED", actionBy: 204, createdAt: dayAt(-100, 10) },
  { consentId: 2, contactId: 5, studentId: 204, action: "REVOKED", actionBy: 204, createdAt: dayAt(-1, 23, 12) },
  { consentId: 3, contactId: 6, studentId: 204, action: "GRANTED", actionBy: 204, createdAt: dayAt(-100, 10) },
]

export const users: User[] = [
  { userId: ADMIN_USER_ID, username: "admin", role: "ADMIN", status: "ACTIVE", ...created(dayAt(-500, 8)), ...alive },
  ...counselors.map<User>((c) => ({
    userId: c.counselorId,
    username: `cv${c.counselorId}`,
    role: "COUNSELOR",
    status: "ACTIVE",
    ...created(c.createdAt),
    ...alive,
  })),
  ...students.map<User>((s) => ({
    userId: s.studentId,
    username: s.studentCode.toLowerCase(),
    role: "STUDENT",
    status: "ACTIVE",
    ...created(s.createdAt),
    ...alive,
  })),
  ...emergencyContacts.map<User>((c) => ({
    userId: c.userId,
    username: `nlh${c.contactId}`,
    role: "CONTACT",
    status: c.isVerified ? "ACTIVE" : "PENDING",
    ...created(c.createdAt),
    ...alive,
  })),
]

// ----------------------------- Ca trực & cấu hình --------------------

export const systemConfig: SystemConfig = {
  configId: 1,
  unitName: "Phòng Tư vấn Tâm lý Sinh viên",
  emergencyPhone: "0900000115",
  notiMethod: "PUSH",
  sessionDurationMinutes: 60,
  backupEscalationMinutes: 3,
  overdueMinutes: 8,
  contactResponseDeadlineMinutes: 15,
  minAggregationThreshold: 5,
  updatedAt: dayAt(-30, 9),
}

export const serviceHours: ServiceHour[] = [
  ...([1, 2, 3, 4, 5] as const).map((d) => ({ serviceHourId: d, dayOfWeek: d, openTime: "07:30:00", closeTime: "17:30:00" })),
  { serviceHourId: 6, dayOfWeek: 6, openTime: "08:00:00", closeTime: "12:00:00" },
]

export const dutyShifts: DutyShift[] = [
  {
    shiftId: 1,
    shiftDate: dateOnly(dayAt(-1, 7)),
    startTime: dayAt(-1, 7, 30),
    endTime: dayAt(-1, 17, 30),
    primaryCounselorId: 102,
    backupCounselorId: 103,
    escalationContactId: ADMIN_USER_ID,
    createdAt: dayAt(-7, 9),
  },
  // Ca hiện tại luôn bao trùm MOCK_NOW để UI "đang trực" hoạt động mọi lúc.
  {
    shiftId: 2,
    shiftDate: dateOnly(minutesAgo(0)),
    startTime: minutesAgo(180),
    endTime: minutesFromNow(300),
    primaryCounselorId: ME_COUNSELOR_ID,
    backupCounselorId: 102,
    escalationContactId: ADMIN_USER_ID,
    createdAt: dayAt(-7, 9),
  },
]
// Các ngày tới: cố ý bỏ trống 1 ngày phục vụ để màn Lịch trực cảnh báo "chưa có ca".
for (const [offset, primary, backup] of [
  [1, 102, 103],
  [2, 103, ME_COUNSELOR_ID],
  [4, ME_COUNSELOR_ID, 102],
] as const) {
  dutyShifts.push({
    shiftId: dutyShifts.length + 1,
    shiftDate: dateOnly(dayAt(offset, 7)),
    startTime: dayAt(offset, 7, 30),
    endTime: dayAt(offset, 17, 30),
    primaryCounselorId: primary,
    backupCounselorId: backup,
    escalationContactId: ADMIN_USER_ID,
    createdAt: dayAt(-7, 9),
  })
}
const CURRENT_SHIFT = 2

// ----------------------------- Hồ sơ hỗ trợ --------------------------

function profile(id: number, studentId: number, counselorId: number, receivedDaysAgo: number, summary: string, status: SupportProfile["status"] = "IN_PROGRESS"): SupportProfile {
  return {
    profileId: id,
    studentId,
    assignedCounselorId: counselorId,
    receivedDate: dateOnly(dayAt(-receivedDaysAgo, 9)),
    status,
    summary,
    ...created(dayAt(-receivedDaysAgo, 9)),
  }
}

export const supportProfiles: SupportProfile[] = [
  profile(1, 201, 101, 20, "Áp lực học tập, mất ngủ kéo dài trước kỳ thi."),
  profile(2, 202, 101, 10, "Khó khăn tài chính, phải làm thêm nhiều ca."),
  profile(3, 204, 101, 1, "Mâu thuẫn gia đình; SV đã thu hồi quyền chia sẻ với mẹ."),
  profile(4, 208, 101, 6, "Khó hòa nhập môi trường mới (SV năm nhất)."),
  profile(5, 207, 101, 30, "Căng thẳng đồ án; đã ổn định.", "CLOSED"),
  profile(6, 205, 103, 15, "Lo âu trước thực tập bệnh viện."),
  profile(7, 206, 101, 4, "Tình huống phối hợp khẩn cấp do chuyên viên đánh giá."),
]

export const profileAssignments: ProfileAssignment[] = [
  { assignmentId: 1, profileId: 4, fromCounselorId: null, toCounselorId: 103, assignedBy: 103, assignedAt: dayAt(-6, 9) },
  { assignmentId: 2, profileId: 4, fromCounselorId: 103, toCounselorId: 101, assignedBy: 103, assignedAt: dayAt(-2, 14) },
]

export const supportPlans: SupportPlan[] = [
  { planId: 1, profileId: 1, version: 1, plan: "Tham vấn hằng tuần trong 4 tuần.", nextFollowUpDate: dateOnly(dayAt(-1, 9)), referralResult: null, updatedBy: 101, updatedAt: dayAt(-20, 11) },
  { planId: 2, profileId: 1, version: 2, plan: "Tham vấn hằng tuần; bổ sung bài tập vệ sinh giấc ngủ.", nextFollowUpDate: dateOnly(dayAt(6, 9)), referralResult: "Đã giới thiệu khám chuyên khoa giấc ngủ tại bệnh viện đối tác (ngoài hệ thống).", updatedBy: 101, updatedAt: dayAt(-1, 16, 40) },
  { planId: 3, profileId: 2, version: 1, plan: "Kết nối Phòng CTSV về học bổng hỗ trợ.", nextFollowUpDate: dateOnly(dayAt(2, 9)), referralResult: null, updatedBy: 101, updatedAt: dayAt(-10, 15) },
  { planId: 4, profileId: 4, version: 1, plan: "Theo dõi 2 tuần đầu.", nextFollowUpDate: dateOnly(dayAt(-3, 9)), referralResult: null, updatedBy: 103, updatedAt: dayAt(-6, 10) },
  { planId: 5, profileId: 4, version: 2, plan: "Nhận bàn giao; hẹn gặp lại sau buổi vắng mặt.", nextFollowUpDate: dateOnly(dayAt(1, 9)), referralResult: null, updatedBy: 101, updatedAt: dayAt(-2, 15) },
]

// ----------------------------- Khảo sát ------------------------------

const surveyQuestions: Survey["questions"] = [1, 2, 3, 4].map((n) => ({
  id: `q${n}`,
  text: `Câu hỏi mẫu số ${n} (nội dung thật do chuyên viên nhập)`,
  required: n <= 3,
  options: [0, 1, 2, 3].map((s) => ({ value: String(s), label: `Mức ${s}`, score: s * 2 })),
}))

export const surveys: Survey[] = [
  {
    surveyId: 1,
    title: "Bộ khảo sát mức độ căng thẳng (mẫu)",
    source: "Nhóm chuyên viên - tài liệu nội bộ",
    version: "1.0",
    questions: surveyQuestions,
    scoringRules: { bands: [ { min: 0, max: 8, label: "Thấp" }, { min: 9, max: 16, label: "Trung bình" }, { min: 17, max: 24, label: "Cao - nên trao đổi sớm" } ] },
    createdBy: 101,
    isApproved: true,
    approvedBy: 102,
    approvedAt: dayAt(-60, 10),
    isActiveVersion: true,
    ...created(dayAt(-61, 10)),
    ...alive,
  },
  // Bản nháp do ADMIN nhập, chưa duyệt -> không hiển thị cho SV (FR-12)
  {
    surveyId: 2,
    title: "Bộ khảo sát mức độ căng thẳng (mẫu)",
    source: "Nhóm chuyên viên - tài liệu nội bộ",
    version: "1.1",
    questions: surveyQuestions,
    scoringRules: { bands: [ { min: 0, max: 10, label: "Thấp" }, { min: 11, max: 24, label: "Cần trao đổi" } ] },
    createdBy: ADMIN_USER_ID,
    isApproved: false,
    approvedBy: null,
    approvedAt: null,
    isActiveVersion: false,
    ...created(dayAt(-2, 10)),
    ...alive,
  },
]

export const surveyResults: SurveyResult[] = [
  { resultId: 1, studentId: 201, surveyId: 1, score: 12, responses: { q1: "2", q2: "2", q3: "2" }, status: "COMPLETE", ...created(dayAt(-21, 20)), ...alive },
  // Điểm cao nhưng KHÔNG sinh cảnh báo (BR-03, US13)
  { resultId: 2, studentId: 202, surveyId: 1, score: 22, responses: { q1: "3", q2: "3", q3: "3", q4: "2" }, status: "COMPLETE", ...created(dayAt(-1, 21)), ...alive },
  // Thiếu câu bắt buộc -> score null (FR-13)
  { resultId: 3, studentId: 208, surveyId: 1, score: null, responses: { q1: "1" }, status: "INCOMPLETE", ...created(minutesAgo(55)), ...alive },
]

// ----------------------------- Sự kiện hỗ trợ ------------------------

let reqSeq = 0
function request(p: Partial<SupportRequest> & Pick<SupportRequest, "studentId" | "source" | "status" | "createdAt">): SupportRequest {
  reqSeq += 1
  const prefix = p.source === "NORMAL" ? "REQ" : "SOS"
  return {
    requestId: reqSeq,
    requestCode: `${prefix}-${dateOnly(p.createdAt).replaceAll("-", "")}-${String(reqSeq).padStart(4, "0")}`,
    idempotencyKey: p.source === "STUDENT_SOS" ? `sos-${p.studentId}-${Date.parse(p.createdAt)}` : null,
    profileId: null,
    createdBy: p.studentId,
    assignedTo: null,
    shiftId: p.source === "NORMAL" ? null : CURRENT_SHIFT,
    issueGroup: null,
    description: null,
    contactPhone: null,
    isOutOfHours: false,
    severityLevel: p.source === "STUDENT_SOS" ? "EMERGENCY" : null,
    severityDecidedBy: null,
    severityDecidedAt: null,
    acknowledgedAt: null,
    backupNotifiedAt: null,
    escalatedToSupervisorAt: null,
    verifyResult: null,
    isFalseSOS: false,
    falseSOSReason: null,
    falseSOSMarkedBy: null,
    falseSOSMarkedAt: null,
    resolutionNote: null,
    closedBy: null,
    closedAt: null,
    updatedAt: null,
    deletedAt: null,
    ...p,
  }
}

const R4_CREATED = minutesAgo(40)
const R5_CREATED = dayAt(-1, 23, 10)
const R6_CREATED = minutesAgo(120)
const R7_CREATED = hoursAgo(3)

export const supportRequests: SupportRequest[] = [
  // #1 SOS vừa tạo
  request({ studentId: 205, source: "STUDENT_SOS", status: "PENDING", createdAt: minutesAgo(1), profileId: 6, contactPhone: "0900002205" }),
  // #2 SOS 5 phút - đã chuyển dự phòng
  request({ studentId: 202, source: "STUDENT_SOS", status: "PENDING", createdAt: minutesAgo(5), backupNotifiedAt: minutesAgo(2), profileId: 2, updatedAt: minutesAgo(2) }),
  // #3 SOS quá hạn - SV không có NLH
  request({
    studentId: 203, source: "STUDENT_SOS", status: "OVERDUE", createdAt: minutesAgo(12),
    backupNotifiedAt: minutesAgo(9), escalatedToSupervisorAt: minutesAgo(4), updatedAt: minutesAgo(4),
  }),
  // #4 SOS cần liên hệ lại
  request({
    studentId: 201, source: "STUDENT_SOS", status: "NEED_RECONTACT", createdAt: R4_CREATED, profileId: 1,
    assignedTo: 101, acknowledgedAt: addMinutes(R4_CREATED, 2), description: "Em thấy rất tệ, không muốn đi thi nữa.",
    updatedAt: minutesAgo(10),
  }),
  // #5 SOS ngoài giờ, bàn giao ca
  request({
    studentId: 204, source: "STUDENT_SOS", status: "IN_PROGRESS", createdAt: R5_CREATED, isOutOfHours: true, shiftId: null, profileId: 3,
    assignedTo: 101, acknowledgedAt: dayAt(0, 7, 40), contactPhone: "0900009999",
    description: "Cãi nhau lớn với gia đình, em đã ra khỏi nhà.", updatedAt: minutesAgo(30),
  }),
  // #6 Chuyên viên khởi tạo
  request({
    studentId: 206, source: "COUNSELOR_INITIATED", status: "IN_PROGRESS", createdAt: R6_CREATED, createdBy: 101, profileId: 7,
    assignedTo: 101, severityLevel: "EMERGENCY", severityDecidedBy: 101, severityDecidedAt: R6_CREATED, issueGroup: "OTHER",
    description: "Trong buổi gặp, SV chia sẻ dấu hiệu nguy cơ; cần phối hợp người thân ngay.", updatedAt: minutesAgo(45),
  }),
  // #7 SOS bấm nhầm
  request({
    studentId: 207, source: "STUDENT_SOS", status: "CLOSED", createdAt: R7_CREATED, profileId: 5,
    assignedTo: 101, acknowledgedAt: addMinutes(R7_CREATED, 1), isFalseSOS: true,
    falseSOSReason: "Sinh viên xác nhận bấm nhầm khi điện thoại để trong túi.", falseSOSMarkedBy: 101, falseSOSMarkedAt: addMinutes(R7_CREATED, 6),
    verifyResult: "Đã gọi, SV an toàn tại lớp.", resolutionNote: "Bấm nhầm. Đã gửi đính chính tới đầu mối trường.",
    closedBy: 101, closedAt: addMinutes(R7_CREATED, 10), updatedAt: addMinutes(R7_CREATED, 10),
  }),
  // #8 Yêu cầu thường chờ tiếp nhận
  request({ studentId: 208, source: "NORMAL", status: "PENDING", createdAt: minutesAgo(50), issueGroup: "ACADEMIC", description: "Em không theo kịp môn lập trình, rất lo bị cảnh cáo học vụ." }),
  // #9 Yêu cầu thường mức PRIORITY
  request({
    studentId: 202, source: "NORMAL", status: "ACKNOWLEDGED", createdAt: dayAt(-1, 21, 30), issueGroup: "FINANCIAL", profileId: 2,
    assignedTo: 101, acknowledgedAt: dayAt(0, 8, 5), severityLevel: "PRIORITY", severityDecidedBy: 101, severityDecidedAt: dayAt(0, 8, 10),
    description: "Gia đình gặp khó khăn, em phải làm thêm đến khuya.", updatedAt: dayAt(0, 8, 10),
  }),
  // #10 Yêu cầu thường đã đóng
  request({
    studentId: 207, source: "NORMAL", status: "CLOSED", createdAt: dayAt(-12, 10), issueGroup: "RELATIONSHIP", profileId: 5,
    assignedTo: 101, acknowledgedAt: dayAt(-12, 11), severityLevel: "NORMAL", severityDecidedBy: 101, severityDecidedAt: dayAt(-12, 11),
    resolutionNote: "Hoàn thành 3 buổi tham vấn; SV tự đánh giá ổn định.", closedBy: 101, closedAt: dayAt(-3, 16), updatedAt: dayAt(-3, 16),
  }),
  // #11 Được chuyển từ chuyên viên 103
  request({
    studentId: 208, source: "NORMAL", status: "IN_PROGRESS", createdAt: dayAt(-6, 8, 30), issueGroup: "OTHER", profileId: 4,
    assignedTo: 101, acknowledgedAt: dayAt(-6, 9), severityLevel: "NORMAL", severityDecidedBy: 103, severityDecidedAt: dayAt(-6, 9),
    description: "Em thấy cô đơn, chưa quen ai ở trường.", updatedAt: dayAt(-2, 14),
  }),
  // #12 SOS đã tiếp nhận nhưng chưa gọi SV
  request({
    studentId: 207, source: "STUDENT_SOS", status: "ACKNOWLEDGED", createdAt: minutesAgo(16), profileId: 5,
    assignedTo: 101, acknowledgedAt: minutesAgo(15), updatedAt: minutesAgo(15),
  }),
]

export const requestUpdates: RequestUpdate[] = [
  { updateId: 1, requestId: 4, content: "Em đang ở thư viện tầng 3.", createdBy: 201, createdAt: addMinutes(R4_CREATED, 1) },
  { updateId: 2, requestId: 5, content: "Em đang ở nhà bạn ở quận 7, số này liên lạc được: 0900009999.", createdBy: 204, createdAt: dayAt(-1, 23, 25) },
  { updateId: 3, requestId: 5, content: "Em ổn hơn rồi nhưng không muốn bố mẹ biết em ở đâu.", createdBy: 204, createdAt: minutesAgo(30) },
  { updateId: 4, requestId: 9, content: "Chuyên viên sẽ gọi lại cho bạn trong hôm nay.", createdBy: 101, createdAt: dayAt(0, 8, 12) },
]

let actSeq = 0
const act = (requestId: number, actionType: RequestAction["actionType"], performedAt: string, note: string | null, performedBy = 101): RequestAction =>
  ({ actionId: ++actSeq, requestId, actionType, note, performedBy, performedAt })

export const requestActions: RequestAction[] = [
  act(4, "ACKNOWLEDGED", addMinutes(R4_CREATED, 2), null),
  act(4, "CALL_LOGGED", addMinutes(R4_CREATED, 3), "Gọi SV lần 1 không bắt máy."),
  act(4, "PARALLEL_UNIT_CONTACTED", addMinutes(R4_CREATED, 5), "Đã báo bảo vệ thư viện kiểm tra tầng 3 (BR-08)."),
  act(4, "INTERNAL_NOTE", minutesAgo(10), "Ghi chú nội bộ: SV có tiền sử mất ngủ (xem hồ sơ #1). Ưu tiên gọi bố nếu mẹ tiếp tục không nghe."),
  act(5, "HANDOVER", dayAt(0, 7, 35), "Nhận bàn giao từ ca đêm.", 102),
  act(5, "ACKNOWLEDGED", dayAt(0, 7, 40), null),
  act(5, "INTERNAL_NOTE", dayAt(0, 7, 50), "SV yêu cầu không báo mẹ. Quyền chia sẻ với mẹ đã thu hồi lúc 23:12 - KHÔNG liên hệ mẹ."),
  act(6, "SEVERITY_SET", R6_CREATED, "Chuyển quy trình khẩn cấp sau buổi gặp trực tiếp."),
  act(6, "ALERT_CREATED", addMinutes(R6_CREATED, 3), "Chọn anh trai thay bố mẹ (FR-33)."),
  act(6, "INTERNAL_NOTE", minutesAgo(45), "Anh trai xác nhận sẽ đến KTX trong 30 phút."),
  act(7, "ACKNOWLEDGED", addMinutes(R7_CREATED, 1), null),
  act(7, "FALSE_SOS_MARKED", addMinutes(R7_CREATED, 6), "SV bấm nhầm."),
  act(7, "CORRECTION_SENT", addMinutes(R7_CREATED, 7), "Đã gửi đính chính tới đầu mối trường."),
  act(7, "CLOSED", addMinutes(R7_CREATED, 10), null),
  act(9, "SEVERITY_SET", dayAt(0, 8, 10), "Điểm khảo sát chỉ tham khảo; chọn PRIORITY do SV mô tả làm thêm đến khuya."),
  act(10, "CLOSED", dayAt(-3, 16), null),
  act(11, "TRANSFERRED", dayAt(-2, 14), "Chuyển cho CV Lan do phù hợp chuyên môn tham vấn học đường.", 103),
  act(12, "ACKNOWLEDGED", minutesAgo(15), null),
]

export const requestHandovers: RequestHandover[] = [
  { handoverId: 1, requestId: 5, fromCounselorId: 102, toCounselorId: 101, note: "SOS ngoài giờ lúc 23:10, chưa ai xử lý. SV đã bổ sung số liên lạc.", handoverAt: dayAt(0, 7, 35) },
]

export const callLogs: CallLog[] = [
  { callId: 1, requestId: 4, targetType: "STUDENT", contactId: null, calledBy: 101, calledAt: addMinutes(R4_CREATED, 3), result: "NO_ANSWER", note: null },
  { callId: 2, requestId: 4, targetType: "STUDENT", contactId: null, calledBy: 101, calledAt: addMinutes(R4_CREATED, 8), result: "NO_ANSWER", note: "Gọi lần 2." },
  { callId: 3, requestId: 4, targetType: "CONTACT", contactId: 1, calledBy: 101, calledAt: minutesAgo(20), result: "BUSY", note: null },
  { callId: 4, requestId: 5, targetType: "STUDENT", contactId: null, calledBy: 101, calledAt: dayAt(0, 7, 42), result: "ANSWERED", note: "Gọi số SV cung cấp (0900009999). SV an toàn." },
  { callId: 5, requestId: 6, targetType: "STUDENT", contactId: null, calledBy: 101, calledAt: addMinutes(R6_CREATED, 1), result: "ANSWERED", note: null },
  { callId: 6, requestId: 6, targetType: "CONTACT", contactId: 8, calledBy: 101, calledAt: addMinutes(R6_CREATED, 10), result: "ANSWERED", note: "Anh trai đồng ý hỗ trợ." },
  { callId: 7, requestId: 7, targetType: "STUDENT", contactId: null, calledBy: 101, calledAt: addMinutes(R7_CREATED, 2), result: "ANSWERED", note: null },
  // #12: cố tình không có call log tới SV
]

let alertSeq = 0
function alert(p: Partial<EmergencyAlert> & Pick<EmergencyAlert, "requestId" | "deliveryStatus" | "createdAt">): EmergencyAlert {
  return {
    alertId: ++alertSeq,
    recipientType: "CONTACT",
    contactId: null,
    alternateRecipientReason: null,
    sharingBasis: "CONSENT",
    usedSchoolFallback: false,
    exceptionReason: null,
    exceptionBasis: null,
    exceptionScope: null,
    authorizedBy: null,
    authorizedAt: null,
    sentAt: p.deliveryStatus === "DELIVERED" || p.deliveryStatus === "FAILED" ? p.createdAt : null,
    expiresAt: addMinutes(p.createdAt, 24 * 60),
    recipientAck: null,
    canHelp: null,
    createdBy: 101,
    updatedAt: null,
    deletedAt: null,
    ...p,
  }
}

export const emergencyAlerts: EmergencyAlert[] = [
  alert({ requestId: 1, contactId: 7, deliveryStatus: "DELIVERED", createdAt: minutesAgo(1), createdBy: 205 }),
  alert({ requestId: 2, contactId: 3, deliveryStatus: "DELIVERED", createdAt: minutesAgo(5), createdBy: 202 }),
  alert({ requestId: 3, recipientType: "SCHOOL_FOCAL_POINT", usedSchoolFallback: true, deliveryStatus: "DELIVERED", createdAt: minutesAgo(12), createdBy: 203 }),
  alert({ requestId: 4, contactId: 1, deliveryStatus: "FAILED", createdAt: R4_CREATED, createdBy: 201 }),
  // Giao thành công nhưng quá 15' chưa phản hồi (FR-38)
  alert({ requestId: 4, contactId: 2, deliveryStatus: "DELIVERED", createdAt: addMinutes(R4_CREATED, 1), createdBy: 201 }),
  // Đang chờ gửi thì SV thu hồi quyền -> CANCELLED (US07)
  alert({ requestId: 5, contactId: 5, deliveryStatus: "CANCELLED", createdAt: R5_CREATED, createdBy: 204, updatedAt: dayAt(-1, 23, 12) }),
  // Sáng nay CV thử gửi lại cho mẹ -> BLOCKED (US22)
  alert({ requestId: 5, contactId: 5, deliveryStatus: "BLOCKED", createdAt: dayAt(0, 7, 45) }),
  alert({ requestId: 5, contactId: 6, deliveryStatus: "DELIVERED", createdAt: dayAt(0, 7, 46), recipientAck: dayAt(0, 7, 58), canHelp: false }),
  // FR-33: chọn anh trai thay bố mẹ
  alert({
    requestId: 6, contactId: 8, deliveryStatus: "DELIVERED", createdAt: addMinutes(R6_CREATED, 3),
    alternateRecipientReason: "Liên hệ bố mẹ có thể làm tình huống căng thẳng hơn theo chia sẻ của SV.",
    recipientAck: addMinutes(R6_CREATED, 9), canHelp: true,
  }),
  // FR-34: chia sẻ ngoại lệ do ADMIN phê duyệt
  alert({
    requestId: 6, recipientType: "SCHOOL_FOCAL_POINT", sharingBasis: "EXCEPTION", deliveryStatus: "DELIVERED", createdAt: addMinutes(R6_CREATED, 20),
    exceptionReason: "Không lấy được chấp thuận kịp thời, SV không liên lạc được 15 phút.",
    exceptionBasis: "Quy trình xử lý khẩn cấp đã được trường phê duyệt, mục 4.2.",
    exceptionScope: "Họ tên, mã SV, khu KTX. Không chia sẻ nội dung tham vấn.",
    authorizedBy: ADMIN_USER_ID, authorizedAt: addMinutes(R6_CREATED, 19), createdBy: ADMIN_USER_ID,
    recipientAck: addMinutes(R6_CREATED, 25), canHelp: true,
  }),
  alert({ requestId: 7, recipientType: "SCHOOL_FOCAL_POINT", usedSchoolFallback: true, deliveryStatus: "DELIVERED", createdAt: R7_CREATED, createdBy: 207, recipientAck: addMinutes(R7_CREATED, 4), canHelp: true }),
  alert({ requestId: 12, recipientType: "SCHOOL_FOCAL_POINT", usedSchoolFallback: true, deliveryStatus: "PENDING", createdAt: minutesAgo(16), createdBy: 207 }),
]

// ----------------------------- Lịch & phiên tham vấn -----------------

const SLOT = systemConfig.sessionDurationMinutes

function slot(id: number, counselorId: number, start: string): CounselorAvailability {
  return { availabilityId: id, counselorId, startTime: start, endTime: addMinutes(start, SLOT), ...created(dayAt(-14, 9)), ...alive }
}

export const availability: CounselorAvailability[] = [
  slot(1, 101, dayAt(1, 9)),
  slot(2, 101, todayPlusHours(2)),
  slot(3, 101, dayAt(2, 10)), // bị SV hủy -> mở lại
  slot(4, 101, dayAt(1, 14)),
  slot(5, 101, dayAt(-1, 9)),
  slot(6, 101, dayAt(-2, 15)),
  slot(7, 103, dayAt(1, 10)), // lịch của CV 103, CV 101 thay buổi
  slot(8, 101, dayAt(3, 9)),
  slot(9, 101, dayAt(-1, 14)),
  slot(10, 101, dayAt(2, 14)),
  slot(11, 101, dayAt(3, 14)),
  slot(12, 101, dayAt(-5, 10)),
]

function appt(p: Partial<Appointment> & Pick<Appointment, "appointmentId" | "studentId" | "availabilityId" | "status">): Appointment {
  return {
    counselorId: 101,
    substituteCounselorId: null,
    profileId: null,
    rescheduleNote: null,
    cancelledReason: null,
    confirmedBy: null,
    confirmedAt: null,
    cancelledBy: null,
    cancelledAt: null,
    ...created(dayAt(-3, 10)),
    ...alive,
    ...p,
  }
}

export const appointments: Appointment[] = [
  appt({ appointmentId: 1, studentId: 207, availabilityId: 1, status: "PENDING", createdAt: minutesAgo(90) }),
  appt({ appointmentId: 2, studentId: 201, availabilityId: 2, status: "CONFIRMED", profileId: 1, confirmedBy: 101, confirmedAt: dayAt(-2, 9) }),
  appt({ appointmentId: 3, studentId: 202, availabilityId: 3, status: "CANCELLED", profileId: 2, cancelledBy: 202, cancelledAt: minutesAgo(200), cancelledReason: "Trùng lịch thi giữa kỳ." }),
  appt({ appointmentId: 4, studentId: 204, availabilityId: 4, status: "RESCHEDULE_REQUESTED", profileId: 3, confirmedBy: 101, confirmedAt: dayAt(-1, 10), rescheduleNote: "Em muốn đổi sang chiều thứ Sáu nếu được.", updatedAt: minutesAgo(60) }),
  appt({ appointmentId: 5, studentId: 201, availabilityId: 5, status: "COMPLETED", profileId: 1, confirmedBy: 101, confirmedAt: dayAt(-4, 9) }),
  // Vắng mặt -> danh sách cần liên hệ lại, KHÔNG tạo sự kiện khẩn cấp (BR-09)
  appt({ appointmentId: 6, studentId: 208, availabilityId: 6, status: "NO_SHOW", profileId: 4, confirmedBy: 101, confirmedAt: dayAt(-4, 9), updatedAt: dayAt(-2, 16) }),
  // US17: CV 101 thay buổi của CV 103
  appt({ appointmentId: 7, studentId: 205, availabilityId: 7, status: "CONFIRMED", counselorId: 103, substituteCounselorId: 101, profileId: 6, confirmedBy: 103, confirmedAt: dayAt(-3, 9) }),
  appt({ appointmentId: 8, studentId: 206, availabilityId: 8, status: "CANCELLED", profileId: 7, confirmedBy: 101, confirmedAt: dayAt(-2, 9), cancelledBy: 101, cancelledAt: minutesAgo(300), cancelledReason: "Chuyên viên nghỉ phép đột xuất; đã đề xuất lịch khác." }),
  // Hoàn thành nhưng chưa ghi phiên
  appt({ appointmentId: 9, studentId: 202, availabilityId: 9, status: "COMPLETED", profileId: 2, confirmedBy: 101, confirmedAt: dayAt(-3, 9) }),
  appt({ appointmentId: 10, studentId: 207, availabilityId: 12, status: "COMPLETED", profileId: 5, confirmedBy: 101, confirmedAt: dayAt(-7, 9) }),
]

export const counselingSessions: CounselingSession[] = [
  { sessionId: 1, appointmentId: 5, profileId: 1, sessionTime: dayAt(-1, 9), createdBy: 101, createdAt: dayAt(-1, 10, 5) },
  { sessionId: 2, appointmentId: 10, profileId: 5, sessionTime: dayAt(-5, 10), createdBy: 101, createdAt: dayAt(-5, 11) },
]

export const sessionNoteVersions: SessionNoteVersion[] = [
  {
    versionId: 1, sessionId: 1, version: 1,
    content: "SV ngủ 4-5 tiếng/đêm, lo lắng về điểm GPA.",
    assessment: "Căng thẳng mức trung bình liên quan học tập.",
    sharedInstructions: "Thử lịch ngủ cố định 23h-6h trong 1 tuần.",
    nextAppointmentDate: dayAt(6, 9), editedBy: 101, editedAt: dayAt(-1, 10, 5),
  },
  {
    versionId: 2, sessionId: 1, version: 2,
    content: "SV ngủ 4-5 tiếng/đêm, lo lắng về điểm GPA. Bổ sung: có dùng cà phê sau 20h.",
    assessment: "Căng thẳng mức trung bình liên quan học tập; cần theo dõi giấc ngủ sát hơn.",
    sharedInstructions: "Thử lịch ngủ cố định 23h-6h trong 1 tuần; không dùng cà phê sau 15h.",
    nextAppointmentDate: dayAt(6, 9), editedBy: 101, editedAt: dayAt(-1, 16, 30),
  },
  {
    versionId: 3, sessionId: 2, version: 1,
    content: "Đồ án đã nộp, SV cảm thấy nhẹ nhõm.",
    assessment: "Ổn định, có thể kết thúc hồ sơ.",
    sharedInstructions: "Liên hệ lại bất cứ khi nào cần.",
    nextAppointmentDate: null, editedBy: 101, editedAt: dayAt(-5, 11),
  },
]

// ----------------------------- Thông báo -----------------------------

let notiSeq = 0
const noti = (p: Partial<Notification> & Pick<Notification, "recipientUserId" | "type" | "status" | "createdAt">): Notification => ({
  notificationId: ++notiSeq,
  requestId: null,
  alertId: null,
  errorCode: null,
  sentAt: p.status === "PENDING" ? null : p.createdAt,
  deliveredAt: p.status === "DELIVERED" ? p.createdAt : null,
  ...p,
})

export const notifications: Notification[] = [
  noti({ recipientUserId: 101, type: "SOS_INTERNAL", status: "DELIVERED", requestId: 1, createdAt: minutesAgo(1) }),
  noti({ recipientUserId: 101, type: "SOS_INTERNAL", status: "DELIVERED", requestId: 2, createdAt: minutesAgo(5) }),
  noti({ recipientUserId: 102, type: "BACKUP_ESCALATION", status: "DELIVERED", requestId: 2, createdAt: minutesAgo(2) }),
  noti({ recipientUserId: 101, type: "SOS_INTERNAL", status: "DELIVERED", requestId: 3, createdAt: minutesAgo(12) }),
  noti({ recipientUserId: ADMIN_USER_ID, type: "OVERDUE_ESCALATION", status: "DELIVERED", requestId: 3, createdAt: minutesAgo(4) }),
  noti({ recipientUserId: 301, type: "CONTACT_ALERT", status: "FAILED", requestId: 4, alertId: 4, errorCode: "messaging/registration-token-not-registered", createdAt: R4_CREATED }),
  noti({ recipientUserId: 101, type: "RECONTACT_REMINDER", status: "DELIVERED", requestId: 4, createdAt: minutesAgo(25) }),
  noti({ recipientUserId: 101, type: "APPOINTMENT", status: "DELIVERED", createdAt: minutesAgo(90) }),
  noti({ recipientUserId: 101, type: "APPOINTMENT", status: "DELIVERED", createdAt: minutesAgo(60) }),
]

// ----------------------------- Nhật ký hệ thống ----------------------
// Không chứa mật khẩu hay nội dung tham vấn (NFR-04). userId null = hệ thống.

let logSeq = 0
const log = (p: Omit<SystemLog, "logId" | "ipAddress" | "result"> & Partial<Pick<SystemLog, "result">>): SystemLog => ({
  logId: ++logSeq,
  ipAddress: p.userId ? "10.0.12.34" : null,
  result: "SUCCESS",
  ...p,
})

export const systemLogs: SystemLog[] = [
  log({ userId: ADMIN_USER_ID, action: "UPDATE_CONFIG", targetEntity: "SystemConfig", targetEntityId: 1, createdAt: dayAt(-30, 9) }),
  log({ userId: 102, action: "EXPORT_REPORT", targetEntity: "ReportExport", targetEntityId: 1, createdAt: hoursAgo(26) }),
  log({ userId: 101, action: "UPDATE_SESSION_NOTE", targetEntity: "CounselingSession", targetEntityId: 1, createdAt: hoursAgo(20) }),
  log({ userId: ADMIN_USER_ID, action: "AUTHORIZE_EXCEPTION", targetEntity: "EmergencyAlert", targetEntityId: 10, createdAt: addMinutes(R6_CREATED, 19) }),
  // FR-50: chuyên viên mở hồ sơ không thuộc mình -> bị chặn, vẫn ghi log
  log({ userId: 103, action: "VIEW_PROFILE", targetEntity: "SupportProfile", targetEntityId: 1, result: "DENIED", createdAt: hoursAgo(5) }),
  log({ userId: 101, action: "LOGIN", targetEntity: null, targetEntityId: null, createdAt: hoursAgo(3) }),
  log({ userId: ADMIN_USER_ID, action: "LOGIN", targetEntity: null, targetEntityId: null, createdAt: hoursAgo(1) }),
  log({ userId: 101, action: "VIEW_PROFILE", targetEntity: "SupportProfile", targetEntityId: 1, createdAt: minutesAgo(50) }),
  log({ userId: 101, action: "SEND_ALERT", targetEntity: "EmergencyAlert", targetEntityId: 4, createdAt: R4_CREATED }),
  log({ userId: null, action: "ESCALATE_OVERDUE", targetEntity: "SupportRequest", targetEntityId: 3, createdAt: minutesAgo(4) }),
  log({ userId: null, action: "ESCALATE_BACKUP", targetEntity: "SupportRequest", targetEntityId: 2, createdAt: minutesAgo(2) }),
]
