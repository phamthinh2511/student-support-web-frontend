// API Tiếp nhận yêu cầu hỗ trợ cho Chuyên viên (/requests - SE1-28, SE1-66, SE1-67).
// Kết nối trực tiếp với SE100-Backend khi USE_BACKEND = true; tự động fallback mockCounselorApi khi chạy offline.

import { mockCounselorApi } from "@/mocks"
import { useAuthStore } from "@/stores"
import type { AppointmentListItem, IssueGroup, RequestDetail, RequestSource, RequestStatus, SeverityLevel, SurveyResultStatus } from "@/types"
import { request, USE_BACKEND } from "./http"

export interface CounselorSupportRequestStudentDto {
  studentId: number
  studentCode: string
  fullName: string
  avatarUrl?: string | null
  faculty: string | null
  major: string | null
  phoneNumber: string | null
  isPhoneVerified: boolean | null
  email: string | null
}

export interface CounselorSupportRequestAssigneeDto {
  counselorId: number
  fullName: string
  specialization: string | null
}

export interface CounselorSupportRequestSurveyDto {
  resultId: number
  surveyId: number | null
  surveyTitle: string | null
  surveyVersion: string | null
  score: number | null
  maxScore: number | null
  bandLabel: string | null
  status: SurveyResultStatus
  createdAt: string | null
}

export interface CounselorSupportRequestDto {
  requestId: number
  requestCode: string
  source: RequestSource
  status: RequestStatus
  statusNote: string
  issueGroup: IssueGroup | null
  severityLevel: SeverityLevel | null
  description: string | null
  contactPhone: string | null
  resolutionNote?: string | null
  profileId: number | null
  student: CounselorSupportRequestStudentDto
  assignedTo: CounselorSupportRequestAssigneeDto | null
  latestSurvey: CounselorSupportRequestSurveyDto | null
  createdAt: string
  acknowledgedAt: string | null
  updatedAt: string | null
  closedAt: string | null
}

export type AssignedScopeFilter = "all" | "unassigned" | "mine"

export interface CounselorSupportRequestFilter {
  status?: RequestStatus
  issueGroup?: IssueGroup
  assignedScope?: AssignedScopeFilter
  keyword?: string
}

export const COUNSELOR_REQUESTS_QUERY_KEY = ["counselor-support-requests"] as const

const STATUS_NOTE_MAP: Record<RequestStatus, string> = {
  PENDING: "Chưa có chuyên viên tiếp nhận",
  ACKNOWLEDGED: "Chuyên viên đã tiếp nhận yêu cầu",
  IN_PROGRESS: "Đang trong quá trình hỗ trợ",
  NEED_RECONTACT: "Cần liên hệ lại",
  OVERDUE: "Đang chờ điều phối bổ sung",
  CLOSED: "Yêu cầu đã hoàn tất",
}

function foldForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
}

function mapMockDetailToDto(detail: RequestDetail): CounselorSupportRequestDto {
  return {
    requestId: detail.requestId,
    requestCode: detail.requestCode,
    source: detail.source,
    status: detail.status,
    statusNote: STATUS_NOTE_MAP[detail.status],
    issueGroup: detail.issueGroup,
    severityLevel: detail.severityLevel,
    description: detail.description,
    contactPhone: detail.contactPhone,
    profileId: detail.profileId,
    student: {
      studentId: detail.student.studentId,
      studentCode: detail.student.studentCode,
      fullName: detail.student.fullName,
      faculty: detail.student.faculty,
      major: detail.student.major,
      phoneNumber: detail.student.phoneNumber,
      isPhoneVerified: detail.student.isPhoneVerified,
      email: detail.student.email,
    },
    assignedTo: detail.assignee
      ? {
          counselorId: detail.assignee.counselorId,
          fullName: detail.assignee.fullName,
          specialization: null,
        }
      : null,
    latestSurvey: detail.latestSurvey
      ? {
          resultId: detail.latestSurvey.resultId,
          surveyId: detail.latestSurvey.surveyId,
          surveyTitle: detail.latestSurvey.surveyTitle,
          surveyVersion: detail.latestSurvey.surveyVersion,
          score: detail.latestSurvey.score,
          maxScore: null,
          bandLabel: detail.latestSurvey.bandLabel,
          status: detail.latestSurvey.status,
          createdAt: detail.latestSurvey.createdAt,
        }
      : null,
    createdAt: detail.createdAt,
    acknowledgedAt: detail.acknowledgedAt,
    updatedAt: detail.updatedAt,
    closedAt: detail.closedAt,
  }
}

export const supportRequestsApi = {
  async list(filter?: CounselorSupportRequestFilter): Promise<CounselorSupportRequestDto[]> {
    if (USE_BACKEND) {
      return request<CounselorSupportRequestDto[]>("/counselor/support-requests", {
        query: {
          status: filter?.status,
          issueGroup: filter?.issueGroup,
          assignedScope: filter?.assignedScope,
          keyword: filter?.keyword?.trim() || undefined,
        },
      })
    }

    const rows = await mockCounselorApi.listSupportRequests()
    const details = await Promise.all(rows.map((row) => mockCounselorApi.getRequest(row.requestId)))
    const me = useAuthStore.getState().user?.counselorId ?? null
    const needle = filter?.keyword?.trim() ? foldForSearch(filter.keyword.trim()) : ""

    return details
      .map(mapMockDetailToDto)
      .filter((item) => !filter?.status || item.status === filter.status)
      .filter((item) => !filter?.issueGroup || item.issueGroup === filter.issueGroup)
      .filter((item) => {
        if (filter?.assignedScope === "unassigned") return item.assignedTo === null
        if (filter?.assignedScope === "mine") return me !== null && item.assignedTo?.counselorId === me
        return true
      })
      .filter((item) => {
        if (!needle) return true
        const hay = `${item.requestCode} ${item.student.studentCode} ${item.student.fullName} ${item.description ?? ""}`
        return foldForSearch(hay).includes(needle)
      })
  },

  async getDetail(requestId: number): Promise<CounselorSupportRequestDto> {
    if (USE_BACKEND) {
      return request<CounselorSupportRequestDto>(`/counselor/support-requests/${requestId}`)
    }
    const detail = await mockCounselorApi.getRequest(requestId)
    return mapMockDetailToDto(detail)
  },

  async acknowledge(requestId: number): Promise<CounselorSupportRequestDto> {
    if (USE_BACKEND) {
      return request<CounselorSupportRequestDto>(`/counselor/support-requests/${requestId}/acknowledge`, {
        method: "POST",
      })
    }
    await mockCounselorApi.acknowledge(requestId)
    const detail = await mockCounselorApi.getRequest(requestId)
    return mapMockDetailToDto(detail)
  },

  async close(requestId: number, resolutionNote: string): Promise<CounselorSupportRequestDto> {
    if (USE_BACKEND) {
      return request<CounselorSupportRequestDto>(`/counselor/support-requests/${requestId}/close`, {
        method: "POST",
        body: { resolutionNote: resolutionNote.trim() },
      })
    }
    const detail = await mockCounselorApi.getRequest(requestId)
    return { ...mapMockDetailToDto(detail), status: "CLOSED", resolutionNote: resolutionNote.trim() }
  },

  async schedule(requestId: number, availabilityId: number, note?: string): Promise<AppointmentListItem> {
    return request<AppointmentListItem>(`/counselor/support-requests/${requestId}/schedule`, {
      method: "POST",
      body: { availabilityId, note: note?.trim() || undefined },
    })
  },
}
