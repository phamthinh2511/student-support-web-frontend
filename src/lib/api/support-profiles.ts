// API Quản lý hồ sơ hỗ trợ cho Chuyên viên (/profiles - SE1-29).
// Kết nối trực tiếp với SE100-Backend khi USE_BACKEND = true; tự động fallback mockCounselorApi khi chạy offline.

import { mockCounselorApi, type MyProfileDetail, type MyProfileListItem } from "@/mocks"
import type {
  AppointmentStatus,
  ProfileStatus,
  RequestSource,
  RequestStatus,
  SeverityLevel,
  SurveyResultStatus,
} from "@/types"
import { request, USE_BACKEND } from "./http"

export interface CounselorProfileStudentDto {
  studentId: number
  studentCode: string
  fullName: string
  faculty: string | null
  major: string | null
  email: string | null
  phoneNumber: string | null
  isPhoneVerified: boolean | null
}

export interface CounselorProfileAssigneeDto {
  counselorId: number
  fullName: string
  specialization: string | null
  internalPhone?: string | null
}

export interface CounselorProfilePlanDto {
  planId: number
  version: number
  plan: string | null
  nextFollowUpDate: string | null
  referralResult: string | null
  editor: CounselorProfileAssigneeDto
  updatedAt: string
}

export interface CounselorProfileRequestItemDto {
  requestId: number
  requestCode: string
  source: RequestSource
  severityLevel: SeverityLevel | null
  status: RequestStatus
  issueGroup: string | null
  description: string | null
  createdAt: string
}

export interface CounselorProfileSessionItemDto {
  sessionId: number
  appointmentId: number | null
  sessionTime: string
  editor: CounselorProfileAssigneeDto
  sharedInstructions: string | null
  nextAppointmentDate: string | null
}

export interface CounselorProfileAppointmentItemDto {
  appointmentId: number
  startTime: string
  endTime: string
  status: AppointmentStatus
  needsSessionNote: boolean
}

export interface CounselorProfileSurveyResultItemDto {
  resultId: number
  surveyId: number | null
  surveyTitle: string | null
  surveyVersion: string | null
  score: number | null
  maxScore: number | null
  bandLabel: string | null
  status: SurveyResultStatus
  createdAt: string
}

export interface CounselorProfileAssignmentItemDto {
  assignmentId: number
  from: CounselorProfileAssigneeDto | null
  to: CounselorProfileAssigneeDto
  assignedAt: string
}

export interface CounselorProfileListItemDto {
  profileId: number
  studentId: number
  studentCode: string
  fullName: string
  faculty: string | null
  major: string | null
  email: string | null
  phoneNumber: string | null
  status: ProfileStatus
  receivedDate: string
  summary: string | null
  lastSupportAt: string | null
  nextFollowUpDate: string | null
  needsRecontact: boolean
  updatedAt: string
}

export interface CounselorProfileDetailDto {
  profileId: number
  student: CounselorProfileStudentDto
  assignedCounselor: CounselorProfileAssigneeDto
  receivedDate: string
  status: ProfileStatus
  summary: string | null
  latestPlan: CounselorProfilePlanDto | null
  requests: CounselorProfileRequestItemDto[]
  sessions: CounselorProfileSessionItemDto[]
  appointments: CounselorProfileAppointmentItemDto[]
  surveyResults: CounselorProfileSurveyResultItemDto[]
  assignments: CounselorProfileAssignmentItemDto[]
  createdAt: string
  updatedAt: string | null
}

export interface CreateSupportProfilePayload {
  studentId: number
  summary?: string
  linkRequestId?: number
}

export interface UpdateSupportProfileSummaryPayload {
  summary: string
}

export interface UpdateSupportProfileStatusPayload {
  status: ProfileStatus
  summary?: string
}

export const COUNSELOR_PROFILES_QUERY_KEY = ["counselor-support-profiles"] as const
export const COUNSELOR_PROFILE_DETAIL_KEY = (id: number) => ["counselor-support-profile", id] as const

function mapMockItem(m: MyProfileListItem): CounselorProfileListItemDto {
  return {
    profileId: m.profileId,
    studentId: m.student.studentId,
    studentCode: m.student.studentCode,
    fullName: m.student.fullName,
    faculty: m.student.faculty,
    major: null,
    email: null,
    phoneNumber: null,
    status: m.status,
    receivedDate: m.receivedDate,
    summary: m.summary,
    lastSupportAt: m.lastSupportAt,
    nextFollowUpDate: m.nextFollowUpDate,
    needsRecontact: m.needsRecontact,
    updatedAt: m.receivedDate,
  }
}

function mapMockDetail(m: MyProfileDetail): CounselorProfileDetailDto {
  return {
    profileId: m.profileId,
    student: {
      studentId: m.studentId,
      studentCode: m.student.studentCode,
      fullName: m.student.fullName,
      faculty: m.student.faculty,
      major: null,
      email: null,
      phoneNumber: null,
      isPhoneVerified: true,
    },
    assignedCounselor: {
      counselorId: m.assignedCounselorId,
      fullName: "Bạn",
      specialization: null,
    },
    receivedDate: m.receivedDate,
    status: m.status,
    summary: m.summary,
    latestPlan: m.latestPlan
      ? {
          planId: m.latestPlan.planId,
          version: m.latestPlan.version,
          plan: m.latestPlan.plan,
          nextFollowUpDate: m.latestPlan.nextFollowUpDate,
          referralResult: m.latestPlan.referralResult,
          editor: {
            counselorId: m.latestPlan.editor.counselorId,
            fullName: m.latestPlan.editor.fullName,
            specialization: null,
          },
          updatedAt: m.receivedDate,
        }
      : null,
    requests: m.requests.map((r) => ({
      requestId: r.requestId,
      requestCode: r.requestCode,
      source: r.source,
      severityLevel: r.severityLevel,
      status: r.status,
      issueGroup: null,
      description: null,
      createdAt: r.createdAt,
    })),
    sessions: m.sessions.map((s) => ({
      sessionId: s.sessionId,
      appointmentId: s.appointmentId,
      sessionTime: s.sessionTime,
      editor: {
        counselorId: s.latest.editor.counselorId,
        fullName: s.latest.editor.fullName,
        specialization: null,
      },
      sharedInstructions: s.latest.sharedInstructions,
      nextAppointmentDate: s.latest.nextAppointmentDate,
    })),
    appointments: m.appointments.map((a) => ({
      appointmentId: a.appointmentId,
      startTime: a.startTime,
      endTime: a.startTime,
      status: a.status,
      needsSessionNote: a.needsSessionNote,
    })),
    surveyResults: m.surveyResults.map((sr) => ({
      resultId: sr.resultId,
      surveyId: null,
      surveyTitle: null,
      surveyVersion: sr.surveyVersion,
      score: sr.score,
      maxScore: null,
      bandLabel: sr.bandLabel,
      status: sr.status,
      createdAt: sr.createdAt,
    })),
    assignments: m.assignments.map((as) => ({
      assignmentId: as.assignmentId,
      from: as.from
        ? {
            counselorId: as.from.counselorId,
            fullName: as.from.fullName,
            specialization: null,
          }
        : null,
      to: {
        counselorId: as.to.counselorId,
        fullName: as.to.fullName,
        specialization: null,
      },
      assignedAt: as.assignedAt,
    })),
    createdAt: m.receivedDate,
    updatedAt: m.receivedDate,
  }
}

export const supportProfilesApi = {
  async list(status?: ProfileStatus, keyword?: string): Promise<CounselorProfileListItemDto[]> {
    if (USE_BACKEND) {
      return request<CounselorProfileListItemDto[]>("/counselor/profiles", {
        query: {
          status: status || undefined,
          keyword: keyword || undefined,
        },
      })
    }
    const mockList = await mockCounselorApi.listProfiles()
    return mockList.map(mapMockItem)
  },

  async get(profileId: number): Promise<CounselorProfileDetailDto> {
    if (USE_BACKEND) {
      return request<CounselorProfileDetailDto>(`/counselor/profiles/${profileId}`)
    }
    const mockDetail = await mockCounselorApi.getProfile(profileId)
    return mapMockDetail(mockDetail)
  },

  async create(payload: CreateSupportProfilePayload): Promise<CounselorProfileDetailDto> {
    if (USE_BACKEND) {
      return request<CounselorProfileDetailDto>("/counselor/profiles", {
        method: "POST",
        body: payload,
      })
    }
    const created = await mockCounselorApi.getProfile(1)
    return mapMockDetail(created)
  },

  async updateSummary(profileId: number, summary: string): Promise<CounselorProfileDetailDto> {
    if (USE_BACKEND) {
      return request<CounselorProfileDetailDto>(`/counselor/profiles/${profileId}/summary`, {
        method: "PATCH",
        body: { summary },
      })
    }
    const detail = await mockCounselorApi.getProfile(profileId)
    detail.summary = summary
    return mapMockDetail(detail)
  },

  async updateStatus(profileId: number, status: ProfileStatus, summary?: string): Promise<CounselorProfileDetailDto> {
    if (USE_BACKEND) {
      return request<CounselorProfileDetailDto>(`/counselor/profiles/${profileId}/status`, {
        method: "PATCH",
        body: { status, summary },
      })
    }
    const detail = await mockCounselorApi.getProfile(profileId)
    detail.status = status
    if (summary !== undefined) detail.summary = summary
    return mapMockDetail(detail)
  },
}
