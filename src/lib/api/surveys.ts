// API Khảo sát sức khỏe tâm lý (/surveys - Module 4: SE1-24, SE1-25, SE1-26).
// Kết nối trực tiếp với SE100-Backend khi USE_BACKEND = true; tự động fallback dữ liệu mock khi chạy offline.

import { db } from "@/mocks"
import { useAuthStore } from "@/stores"
import { request, USE_BACKEND } from "./http"

export interface SurveyOptionDto {
  id: string
  text: string
  score: number
}

export interface SurveyQuestionDto {
  id: string
  order: number
  content: string
  isRequired: boolean
  options: SurveyOptionDto[]
}

export interface ScoreThresholdDto {
  minScore: number
  maxScore: number
  level: string
  description: string
  recommendation?: string | null
}

export interface ScoringRulesDto {
  maxScore: number
  thresholds: ScoreThresholdDto[]
}

export interface CreateSurveyPayload {
  title: string
  source?: string | null
  version: string
  questions: SurveyQuestionDto[]
  scoringRules: ScoringRulesDto
}

export interface SurveyDto {
  surveyId: number
  title: string
  source: string | null
  version: string
  questions: SurveyQuestionDto[]
  scoringRules: ScoringRulesDto | null
  createdById: number | null
  createdByName: string | null
  isApproved: boolean
  approvedById: number | null
  approvedByName: string | null
  approvedAt: string | null
  isActiveVersion: boolean
  createdAt: string
  updatedAt: string | null
}

export interface SurveyAnswerItemDto {
  questionId: string
  optionId: string
  score: number
}

export type SurveyResultStatusType = "COMPLETE" | "INCOMPLETE"

export interface SurveyResultDto {
  resultId: number
  surveyId: number
  surveyTitle: string | null
  surveyVersion: string | null
  studentId: number
  studentName: string | null
  studentCode: string | null
  score: number | null
  maxScore: number | null
  level: string | null
  levelDescription: string | null
  recommendation: string | null
  responses: SurveyAnswerItemDto[]
  status: SurveyResultStatusType
  disclaimer: string | null
  createdAt: string
}

export interface SurveyResultsFilter {
  surveyId?: number
  status?: SurveyResultStatusType
  keyword?: string
}

export const SURVEY_DISCLAIMER =
  "Kết quả khảo sát chỉ mang tính chất mẫu tham khảo để trao đổi với chuyên viên tâm lý, không phải là chẩn đoán y khoa."

export const STANDARD_STRESS_SURVEY_TEMPLATE: CreateSurveyPayload = {
  title: "Khảo sát sàng lọc căng thẳng học đường",
  source: "Bộ công cụ khảo sát sức khỏe tâm lý sinh viên ĐHQG-HCM",
  version: "v1.0",
  questions: [
    {
      id: "q1",
      order: 1,
      content: "Trong 2 tuần qua, bạn có thường cảm thấy khó tập trung khi học tập không?",
      isRequired: true,
      options: [
        { id: "q1_0", text: "Không bao giờ", score: 0 },
        { id: "q1_1", text: "Hiếm khi (vài ngày)", score: 1 },
        { id: "q1_2", text: "Hơn một nửa số ngày", score: 2 },
        { id: "q1_3", text: "Gần như mỗi ngày", score: 3 },
      ],
    },
    {
      id: "q2",
      order: 2,
      content: "Trong 2 tuần qua, bạn có cảm thấy lo lắng, căng thẳng hoặc bồn chồn không?",
      isRequired: true,
      options: [
        { id: "q2_0", text: "Không bao giờ", score: 0 },
        { id: "q2_1", text: "Hiếm khi (vài ngày)", score: 1 },
        { id: "q2_2", text: "Hơn một nửa số ngày", score: 2 },
        { id: "q2_3", text: "Gần như mỗi ngày", score: 3 },
      ],
    },
    {
      id: "q3",
      order: 3,
      content: "Trong 2 tuần qua, bạn có cảm thấy mệt mỏi hoặc thiếu năng lượng sinh hoạt không?",
      isRequired: true,
      options: [
        { id: "q3_0", text: "Không bao giờ", score: 0 },
        { id: "q3_1", text: "Hiếm khi (vài ngày)", score: 1 },
        { id: "q3_2", text: "Hơn một nửa số ngày", score: 2 },
        { id: "q3_3", text: "Gần như mỗi ngày", score: 3 },
      ],
    },
    {
      id: "q4",
      order: 4,
      content: "Trong 2 tuần qua, bạn có gặp khó khăn trong việc ngủ ngon giấc hoặc thức giấc giữa đêm?",
      isRequired: true,
      options: [
        { id: "q4_0", text: "Không bao giờ", score: 0 },
        { id: "q4_1", text: "Hiếm khi (vài ngày)", score: 1 },
        { id: "q4_2", text: "Hơn một nửa số ngày", score: 2 },
        { id: "q4_3", text: "Gần như mỗi ngày", score: 3 },
      ],
    },
    {
      id: "q5",
      order: 5,
      content: "Trong 2 tuần qua, bạn có cảm thấy áp lực lớn từ các kỳ thi hoặc bài tập nhóm?",
      isRequired: true,
      options: [
        { id: "q5_0", text: "Không bao giờ", score: 0 },
        { id: "q5_1", text: "Hiếm khi (vài ngày)", score: 1 },
        { id: "q5_2", text: "Hơn một nửa số ngày", score: 2 },
        { id: "q5_3", text: "Gần như mỗi ngày", score: 3 },
      ],
    },
  ],
  scoringRules: {
    maxScore: 15,
    thresholds: [
      {
        minScore: 0,
        maxScore: 4,
        level: "Bình thường",
        description: "Mức độ ghi nhận: Bình thường",
        recommendation: "Tiếp tục duy trì lối sống lành mạnh và chế độ học tập cân bằng.",
      },
      {
        minScore: 5,
        maxScore: 9,
        level: "Căng thẳng nhẹ",
        description: "Mức độ ghi nhận: Căng thẳng nhẹ",
        recommendation: "Nên chú ý nghỉ ngơi, tham gia các hoạt động thư giãn hoặc trao đổi với chuyên viên nếu cần.",
      },
      {
        minScore: 10,
        maxScore: 15,
        level: "Cần chú ý theo dõi",
        description: "Mức độ ghi nhận: Cần chú ý theo dõi",
        recommendation: "Khuyến khích đặt lịch hẹn tham vấn với chuyên viên tâm lý để được hỗ trợ định hướng.",
      },
    ],
  },
}

// ----------------------------- Offline Mock Fallback -------------------------

let mockSurveysState: SurveyDto[] | null = null

function getMockSurveys(): SurveyDto[] {
  if (mockSurveysState) return mockSurveysState
  mockSurveysState = db.surveys.map((s) => ({
    surveyId: s.surveyId,
    title: s.title,
    source: s.source,
    version: s.version,
    questions: s.questions.map((q, i) => ({
      id: q.id,
      order: i + 1,
      content: q.text,
      isRequired: q.required,
      options: q.options.map((o) => ({
        id: o.value,
        text: o.label,
        score: o.score,
      })),
    })),
    scoringRules: {
      maxScore: Math.max(...s.scoringRules.bands.map((b) => b.max), 15),
      thresholds: s.scoringRules.bands.map((b) => ({
        minScore: b.min,
        maxScore: b.max,
        level: b.label,
        description: `Mức độ ghi nhận: ${b.label}`,
        recommendation: null,
      })),
    },
    createdById: s.createdBy,
    createdByName: s.createdBy === db.ADMIN_USER_ID ? "admin" : `cv${s.createdBy}`,
    isApproved: s.isApproved,
    approvedById: s.approvedBy,
    approvedByName: db.counselors.find((c) => c.counselorId === s.approvedBy)?.fullName ?? null,
    approvedAt: s.approvedAt,
    isActiveVersion: s.isActiveVersion,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  }))
  return mockSurveysState
}

function getMockResults(): SurveyResultDto[] {
  const surveys = getMockSurveys()
  return db.surveyResults.map((r) => {
    const survey = surveys.find((s) => s.surveyId === r.surveyId)
    const student = db.students.find((st) => st.studentId === r.studentId)
    const maxScore = survey?.scoringRules?.maxScore ?? 24
    const matched =
      r.score !== null && survey?.scoringRules
        ? survey.scoringRules.thresholds.find((t) => r.score! >= t.minScore && r.score! <= t.maxScore)
        : undefined
    return {
      resultId: r.resultId,
      surveyId: r.surveyId,
      surveyTitle: survey?.title ?? "Khảo sát tâm lý",
      surveyVersion: survey?.version ?? "v1.0",
      studentId: r.studentId,
      studentName: student?.fullName ?? `Sinh viên #${r.studentId}`,
      studentCode: student?.studentCode ?? `SV${r.studentId}`,
      score: r.score,
      maxScore,
      level: r.score === null ? "Chưa xác định" : (matched?.level ?? "Chưa xác định"),
      levelDescription:
        r.score === null
          ? "Phiếu khảo sát chưa đủ dữ liệu tính điểm."
          : (matched?.description ?? "Mức độ ghi nhận tham khảo"),
      recommendation: matched?.recommendation ?? null,
      responses: Object.entries(r.responses).map(([questionId, optionId]) => {
        const q = survey?.questions.find((qq) => qq.id === questionId)
        const opt = q?.options.find((oo) => oo.id === optionId)
        return { questionId, optionId, score: opt?.score ?? 0 }
      }),
      status: r.status,
      disclaimer: SURVEY_DISCLAIMER,
      createdAt: r.createdAt,
    }
  })
}

// ----------------------------- Public API ------------------------------------

export const surveysApi = {
  async listAll(): Promise<SurveyDto[]> {
    if (!USE_BACKEND) return [...getMockSurveys()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return request<SurveyDto[]>("/surveys")
  },

  async getDetail(surveyId: number): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const found = getMockSurveys().find((s) => s.surveyId === surveyId)
      if (!found) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      return found
    }
    return request<SurveyDto>(`/surveys/${surveyId}`)
  },

  async create(payload: CreateSurveyPayload): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const list = getMockSurveys()
      if (list.some((s) => s.title === payload.title.trim() && s.version === payload.version.trim())) {
        throw { code: "VERSION_CONFLICT", message: "Bộ khảo sát với tên và phiên bản này đã tồn tại" }
      }
      const me = useAuthStore.getState().user
      const now = new Date().toISOString()
      const created: SurveyDto = {
        surveyId: Math.max(0, ...list.map((s) => s.surveyId)) + 1,
        title: payload.title.trim(),
        source: payload.source?.trim() || null,
        version: payload.version.trim(),
        questions: payload.questions,
        scoringRules: payload.scoringRules,
        createdById: me?.userId ?? 1,
        createdByName: me?.username ?? "admin",
        isApproved: false,
        approvedById: null,
        approvedByName: null,
        approvedAt: null,
        isActiveVersion: false,
        createdAt: now,
        updatedAt: now,
      }
      list.unshift(created)
      return created
    }
    return request<SurveyDto>("/surveys", { method: "POST", body: payload })
  },

  async approve(surveyId: number): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const me = useAuthStore.getState().user
      if (me?.role !== "COUNSELOR") {
        throw { code: "FORBIDDEN", message: "Chỉ chuyên viên tâm lý mới có thẩm quyền phê duyệt bộ khảo sát" }
      }
      const target = getMockSurveys().find((s) => s.surveyId === surveyId)
      if (!target) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      target.isApproved = true
      target.approvedById = me.userId
      target.approvedByName = me.displayName
      target.approvedAt = new Date().toISOString()
      return { ...target }
    }
    return request<SurveyDto>(`/surveys/${surveyId}/approve`, { method: "PUT" })
  },

  async update(surveyId: number, payload: CreateSurveyPayload): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const list = getMockSurveys()
      const target = list.find((s) => s.surveyId === surveyId)
      if (!target) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      if (target.isApproved) {
        throw { code: "VALIDATION_ERROR", message: "Không thể chỉnh sửa bộ khảo sát đã được phê duyệt" }
      }
      target.title = payload.title.trim()
      target.source = payload.source?.trim() || null
      target.version = payload.version.trim()
      target.questions = payload.questions
      target.scoringRules = payload.scoringRules
      target.updatedAt = new Date().toISOString()
      return { ...target }
    }
    return request<SurveyDto>(`/surveys/${surveyId}`, { method: "PUT", body: payload })
  },

  async delete(surveyId: number): Promise<void> {
    if (!USE_BACKEND) {
      const list = getMockSurveys()
      const idx = list.findIndex((s) => s.surveyId === surveyId)
      if (idx < 0) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      if (list[idx].isActiveVersion) {
        throw { code: "VALIDATION_ERROR", message: "Không thể xóa bộ khảo sát đang kích hoạt" }
      }
      list.splice(idx, 1)
      return
    }
    await request<void>(`/surveys/${surveyId}`, { method: "DELETE" })
  },

  async activate(surveyId: number): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const me = useAuthStore.getState().user
      if (me?.role !== "ADMIN") {
        throw { code: "FORBIDDEN", message: "Chỉ quản trị viên mới có quyền kích hoạt bộ khảo sát" }
      }
      const list = getMockSurveys()
      const target = list.find((s) => s.surveyId === surveyId)
      if (!target) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      if (!target.isApproved) {
        throw { code: "VALIDATION_ERROR", message: "Chỉ có thể kích hoạt bộ khảo sát đã được phê duyệt" }
      }
      for (const s of list) {
        if (s.surveyId !== target.surveyId) s.isActiveVersion = false
      }
      target.isActiveVersion = true
      return { ...target }
    }
    return request<SurveyDto>(`/surveys/${surveyId}/activate`, { method: "PUT" })
  },

  async deactivate(surveyId: number): Promise<SurveyDto> {
    if (!USE_BACKEND) {
      const me = useAuthStore.getState().user
      if (me?.role !== "ADMIN") {
        throw { code: "FORBIDDEN", message: "Chỉ quản trị viên mới có quyền tắt kích hoạt bộ khảo sát" }
      }
      const target = getMockSurveys().find((s) => s.surveyId === surveyId)
      if (!target) throw { code: "NOT_FOUND", message: "Không tìm thấy bộ khảo sát" }
      target.isActiveVersion = false
      return { ...target }
    }
    return request<SurveyDto>(`/surveys/${surveyId}/deactivate`, { method: "PUT" })
  },

  async listAllResults(params: SurveyResultsFilter = {}): Promise<SurveyResultDto[]> {
    if (!USE_BACKEND) {
      const kw = params.keyword?.trim().toLowerCase()
      return getMockResults().filter((r) => {
        if (params.surveyId !== undefined && r.surveyId !== params.surveyId) return false
        if (params.status && r.status !== params.status) return false
        if (kw) {
          const hay = `${r.studentCode ?? ""} ${r.studentName ?? ""} ${r.surveyTitle ?? ""}`.toLowerCase()
          if (!hay.includes(kw)) return false
        }
        return true
      })
    }
    return request<SurveyResultDto[]>("/surveys/results", {
      query: {
        surveyId: params.surveyId,
        status: params.status,
        keyword: params.keyword?.trim() || undefined,
      },
    })
  },

  async listStudentResults(studentId: number): Promise<SurveyResultDto[]> {
    if (!USE_BACKEND) {
      return getMockResults().filter((r) => r.studentId === studentId)
    }
    return request<SurveyResultDto[]>(`/surveys/results/students/${studentId}`)
  },

  async getResultDetail(resultId: number): Promise<SurveyResultDto> {
    if (!USE_BACKEND) {
      const found = getMockResults().find((r) => r.resultId === resultId)
      if (!found) throw { code: "NOT_FOUND", message: "Không tìm thấy kết quả khảo sát" }
      return found
    }
    return request<SurveyResultDto>(`/surveys/results/${resultId}`)
  },
}
