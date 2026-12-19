import { request, USE_BACKEND } from "./http"

export type RatingTargetType = "APPOINTMENT" | "SUPPORT_REQUEST" | "SOS"

export interface RatingItemDto {
  ratingId: number
  studentId: number
  studentName: string
  studentCode: string
  studentAvatarUrl?: string | null
  counselorId: number
  counselorName: string
  targetType: RatingTargetType
  targetId: number
  stars: number
  comment: string | null
  createdAt: string
}

export interface CounselorRatingSummaryDto {
  counselorId: number
  counselorName: string
  averageRating: number | null
  ratingCount: number
  distribution: Record<string, number>
  items: RatingItemDto[]
}

export const MY_RATINGS_QUERY_KEY = ["counselor-ratings-me"] as const
export const ADMIN_COUNSELOR_RATINGS_QUERY_KEY = (counselorId: number) =>
  ["admin-counselor-ratings", counselorId] as const

const EMPTY_SUMMARY = (counselorId: number): CounselorRatingSummaryDto => ({
  counselorId,
  counselorName: "",
  averageRating: null,
  ratingCount: 0,
  distribution: { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 },
  items: [],
})

export const ratingsApi = {
  async myCounselorRatings(): Promise<CounselorRatingSummaryDto> {
    if (!USE_BACKEND) return EMPTY_SUMMARY(0)
    return request<CounselorRatingSummaryDto>("/counselor/ratings/me")
  },

  async adminCounselorRatings(counselorId: number): Promise<CounselorRatingSummaryDto> {
    if (!USE_BACKEND) return EMPTY_SUMMARY(counselorId)
    return request<CounselorRatingSummaryDto>(`/admin/counselors/${counselorId}/ratings`)
  },
}
