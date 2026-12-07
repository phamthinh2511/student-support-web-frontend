// API ca trực SOS cho Admin (/admin/shifts) và Chuyên viên (/counselor/shifts).

import { request, USE_BACKEND } from "./http"
import { mockAdminApi, mockCounselorApi, mockCurrentShift, mockRuntimeConfig } from "@/mocks"
import type {
  CounselorRuntimeConfig,
  CounselorSummary,
  CurrentShiftView,
  DutyShiftView,
  ID,
  ISODate,
  UpsertShiftRequest,
} from "@/types"
import type { MyDutyShiftView } from "@/mocks"

export const ADMIN_SHIFTS_QUERY_KEY = ["admin", "shifts"] as const
export const ADMIN_SHIFT_COUNSELORS_QUERY_KEY = ["admin", "shifts", "counselors"] as const
export const COUNSELOR_CURRENT_SHIFT_QUERY_KEY = ["counselor-shifts", "current"] as const
export const COUNSELOR_RUNTIME_CONFIG_QUERY_KEY = ["counselor-shifts", "runtime-config"] as const

export const adminShiftsApi = {
  async listShifts(from: ISODate, to: ISODate): Promise<DutyShiftView[]> {
    if (USE_BACKEND) {
      return request<DutyShiftView[]>("/admin/shifts", { query: { from, to } })
    }
    return mockAdminApi.listShifts(from, to)
  },

  async listCounselors(): Promise<CounselorSummary[]> {
    if (USE_BACKEND) {
      return request<CounselorSummary[]>("/admin/shifts/counselors")
    }
    return mockAdminApi.listCounselors()
  },

  async upsertShift(body: UpsertShiftRequest): Promise<DutyShiftView> {
    if (USE_BACKEND) {
      return request<DutyShiftView>("/admin/shifts", {
        method: "PUT",
        body,
      })
    }
    return mockAdminApi.upsertShift(body)
  },

  async deleteShift(shiftId: ID): Promise<void> {
    if (USE_BACKEND) {
      await request<null>(`/admin/shifts/${shiftId}`, { method: "DELETE" })
      return
    }
    // Fallback offline nếu chưa bật BE.
    await Promise.resolve()
  },
}

export const counselorShiftsApi = {
  async listMyShifts(from: ISODate, to: ISODate): Promise<MyDutyShiftView[]> {
    if (USE_BACKEND) {
      return request<MyDutyShiftView[]>("/counselor/shifts/me", { query: { from, to } })
    }
    const week = await mockCounselorApi.listWeek(from, to)
    return week.shifts
  },

  async getCurrentShift(): Promise<CurrentShiftView> {
    if (USE_BACKEND) {
      return request<CurrentShiftView>("/counselor/shifts/current")
    }
    return mockCurrentShift
  },

  async getRuntimeConfig(): Promise<CounselorRuntimeConfig> {
    if (USE_BACKEND) {
      return request<CounselorRuntimeConfig>("/counselor/shifts/runtime-config")
    }
    return mockRuntimeConfig
  },
}
