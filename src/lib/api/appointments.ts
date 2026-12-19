// API Quản lý lịch hẹn, Phiên tham vấn và Lịch làm việc cho Chuyên viên (SE1-30, SE1-32, SE1-33).
// Kết nối trực tiếp với SE100-Backend khi USE_BACKEND = true; tự động fallback mockCounselorApi khi chạy offline.

import { addDays, fromISODate, toISODate, toLocalDateTime } from "@/lib/format"
import { mockCounselorApi, mockRuntimeConfig, type MyDutyShiftView, type WeekSlotView } from "@/mocks"
import type {
  AppointmentListItem,
  AppointmentStatus,
  CounselingSessionDetail,
  ID,
} from "@/types"
import { counselorShiftsApi } from "./admin-shifts"
import { request, USE_BACKEND } from "./http"

export type CounselorAppointmentRow = AppointmentListItem & { recontacted: boolean }

export interface SessionWorkspace {
  appointment: AppointmentListItem
  session: CounselingSessionDetail | null
  followUpAppointment?: AppointmentListItem | null
  /** Người đang đăng nhập được sửa ghi chú buổi này không (FR-25). */
  canEdit: boolean
  latestPlan: string | null
}

export interface SaveSessionPayload {
  sessionStart?: string | null
  sessionEnd?: string | null
  content: string
  assessment?: string
  sharedInstructions?: string
  followUpPlan?: string
  nextAppointmentDate: string | null
  nextAvailabilityId?: number | null
}

export interface CreateAvailabilityPayload {
  date: string
  from: string
  to: string
  location?: string
}

export interface AvailabilitySlotDto {
  availabilityId: number
  startTime: string
  endTime: string
  location: string | null
  booked: boolean
}

export interface ScheduleConfigDto {
  sessionDurationMinutes: number
  serviceHours: { dayOfWeek: number; openTime: string; closeTime: string }[]
}

export const COUNSELOR_APPOINTMENTS_QUERY_KEY = ["appointments"] as const
export const COUNSELOR_SESSION_QUERY_KEY = (id: ID) => ["session", id] as const
export const COUNSELOR_SCHEDULE_QUERY_KEY = ["schedule"] as const
export const COUNSELOR_SCHEDULE_CONFIG_QUERY_KEY = ["schedule", "config"] as const

const RECONTACTED_STORAGE_KEY = "se100_recontacted_appointments"

function readRecontactedIds(): Set<number> {
  if (typeof window === "undefined") return new Set()
  try {
    const raw = window.localStorage.getItem(RECONTACTED_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is number => typeof x === "number")) : new Set()
  } catch {
    return new Set()
  }
}

function saveRecontactedId(appointmentId: ID): void {
  if (typeof window === "undefined") return
  try {
    const ids = readRecontactedIds()
    ids.add(Number(appointmentId))
    window.localStorage.setItem(RECONTACTED_STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export const counselorAppointmentsApi = {
  async list(status?: AppointmentStatus): Promise<CounselorAppointmentRow[]> {
    if (USE_BACKEND) {
      const items = await request<AppointmentListItem[]>("/counselor/appointments", {
        query: { status: status || undefined },
      })
      const recontactedIds = readRecontactedIds()
      return items.map((a) => ({ ...a, recontacted: recontactedIds.has(a.appointmentId) }))
    }
    const mockItems = await mockCounselorApi.listAppointments()
    return status ? mockItems.filter((a) => a.status === status) : mockItems
  },

  async confirm(appointmentId: ID): Promise<AppointmentListItem> {
    if (USE_BACKEND) {
      return request<AppointmentListItem>(`/counselor/appointments/${appointmentId}/confirm`, { method: "PUT" })
    }
    return mockCounselorApi.confirmAppointment(appointmentId)
  },

  async keep(appointmentId: ID): Promise<AppointmentListItem> {
    if (USE_BACKEND) {
      return request<AppointmentListItem>(`/counselor/appointments/${appointmentId}/keep`, { method: "PUT" })
    }
    return mockCounselorApi.keepAppointment(appointmentId)
  },

  async reject(appointmentId: ID, reason: string): Promise<AppointmentListItem> {
    if (USE_BACKEND) {
      return request<AppointmentListItem>(`/counselor/appointments/${appointmentId}/reject`, {
        method: "PUT",
        body: { reason: reason.trim() },
      })
    }
    return mockCounselorApi.cancelAppointment(appointmentId, reason)
  },

  async markNoShow(appointmentId: ID): Promise<AppointmentListItem> {
    if (USE_BACKEND) {
      return request<AppointmentListItem>(`/counselor/appointments/${appointmentId}/no-show`, { method: "PUT" })
    }
    return mockCounselorApi.markNoShow(appointmentId)
  },

  async markRecontacted(appointmentId: ID): Promise<{ appointmentId: ID }> {
    if (USE_BACKEND) {
      saveRecontactedId(appointmentId)
      return { appointmentId }
    }
    return mockCounselorApi.markRecontacted(appointmentId)
  },

  async getSessionWorkspace(appointmentId: ID): Promise<SessionWorkspace> {
    if (USE_BACKEND) {
      return request<SessionWorkspace>(`/counselor/appointments/${appointmentId}/session`)
    }
    return mockCounselorApi.getSessionWorkspace(appointmentId)
  },

  async saveSession(appointmentId: ID, input: SaveSessionPayload): Promise<SessionWorkspace> {
    if (USE_BACKEND) {
      return request<SessionWorkspace>(`/counselor/appointments/${appointmentId}/session`, {
        method: "POST",
        body: {
          sessionStart: input.sessionStart ?? null,
          sessionEnd: input.sessionEnd ?? null,
          content: input.content,
          assessment: input.assessment ?? "",
          sharedInstructions: input.sharedInstructions ?? "",
          followUpPlan: input.followUpPlan ?? "",
          nextAppointmentDate: input.nextAppointmentDate || null,
          nextAvailabilityId: input.nextAvailabilityId ?? null,
        },
      })
    }
    return mockCounselorApi.saveSession(appointmentId, {
      sessionStart: input.sessionStart ?? "",
      sessionEnd: input.sessionEnd ?? "",
      content: input.content,
      assessment: input.assessment ?? "",
      sharedInstructions: input.sharedInstructions ?? "",
      followUpPlan: input.followUpPlan ?? "",
      nextAppointmentDate: input.nextAppointmentDate,
    })
  },

  async listUpcomingOpenSlots(days = 30): Promise<AvailabilitySlotDto[]> {
    if (!USE_BACKEND) return []
    const now = new Date()
    const fromParam = `${toISODate(now)}T00:00:00`
    const toParam = `${toISODate(addDays(now, days))}T23:59:59`
    const items = await request<AvailabilitySlotDto[]>("/counselor/availability", {
      query: { from: fromParam, to: toParam },
    })
    const nowMs = now.getTime()
    return items
      .filter((s) => !s.booked && new Date(s.startTime).getTime() > nowMs)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  },

  async listWeekSchedule(fromDate: string, toDate: string): Promise<{ slots: WeekSlotView[]; shifts: MyDutyShiftView[] }> {
    if (USE_BACKEND) {
      const fromParam = `${fromDate}T00:00:00`
      const toParam = `${toISODate(addDays(fromISODate(toDate), 1))}T00:00:00`
      const [availSlots, appointments, shifts] = await Promise.all([
        request<AvailabilitySlotDto[]>("/counselor/availability", {
          query: { from: fromParam, to: toParam },
        }),
        request<AppointmentListItem[]>("/counselor/appointments"),
        counselorShiftsApi.listMyShifts(fromDate, toDate).catch(() => [] as MyDutyShiftView[]),
      ])

      const activeStatuses = new Set<AppointmentStatus>(["PENDING", "CONFIRMED", "RESCHEDULE_REQUESTED"])
      const terminalDisplayedStatuses = new Set<AppointmentStatus>(["COMPLETED", "NO_SHOW", "EXPIRED"])
      const bookingBySlotId = new Map<number, AppointmentListItem>()
      for (const ap of appointments) {
        if (activeStatuses.has(ap.status)) {
          bookingBySlotId.set(ap.availabilityId, ap)
        } else if (terminalDisplayedStatuses.has(ap.status) && !bookingBySlotId.has(ap.availabilityId)) {
          bookingBySlotId.set(ap.availabilityId, ap)
        }
      }

      const slots: WeekSlotView[] = availSlots.map((slot) => {
        const booking = bookingBySlotId.get(slot.availabilityId)
        return {
          availabilityId: slot.availabilityId,
          startTime: slot.startTime,
          endTime: slot.endTime,
          location: slot.location,
          booking: booking
            ? {
                appointmentId: booking.appointmentId,
                status: booking.status,
                studentName: booking.student.fullName,
              }
            : null,
        }
      })
      return { slots, shifts }
    }
    const mockWeek = await mockCounselorApi.listWeek(fromDate, toDate)
    return { slots: mockWeek.slots, shifts: mockWeek.shifts }
  },

  async getScheduleConfig(): Promise<ScheduleConfigDto> {
    if (USE_BACKEND) {
      return request<ScheduleConfigDto>("/counselor/availability/config")
    }
    return {
      sessionDurationMinutes: mockRuntimeConfig.config.sessionDurationMinutes,
      serviceHours: mockRuntimeConfig.serviceHours,
    }
  },

  async createAvailability(input: CreateAvailabilityPayload): Promise<{ created: number }> {
    if (USE_BACKEND) {
      const created = await request<AvailabilitySlotDto[]>("/counselor/availability", {
        method: "POST",
        body: {
          startTime: toLocalDateTime(input.date, input.from),
          endTime: toLocalDateTime(input.date, input.to),
          location: input.location?.trim() || undefined,
        },
      })
      return { created: created.length }
    }
    return mockCounselorApi.createAvailability({
      startTime: new Date(`${input.date}T${input.from}:00`).toISOString(),
      endTime: new Date(`${input.date}T${input.to}:00`).toISOString(),
    })
  },

  async deleteAvailability(availabilityId: ID): Promise<{ availabilityId: ID }> {
    if (USE_BACKEND) {
      await request<void>(`/counselor/availability/${availabilityId}`, { method: "DELETE" })
      return { availabilityId }
    }
    return mockCounselorApi.deleteAvailability(availabilityId)
  },
}
