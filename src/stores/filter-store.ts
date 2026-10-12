// FilterStore - bộ lọc / sắp xếp / view mode của các màn hình danh sách.
// Lưu localStorage để giữ lựa chọn giữa các lần mở; KHÔNG chứa dữ liệu nhạy cảm.
// Đối tượng `ticketQuery` khớp RequestListQuery nên truyền thẳng làm queryKey.

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { AppointmentListQuery, RequestListQuery } from "@/types"

export type QueueTab = "active" | "sos" | "recontact" | "mine" | "closed"
export type AppointmentView = "list" | "week" | "day"

const TAB_PRESETS: Record<QueueTab, RequestListQuery> = {
  active: { status: ["PENDING", "OVERDUE", "ACKNOWLEDGED", "IN_PROGRESS", "NEED_RECONTACT"] },
  sos: { source: ["STUDENT_SOS", "COUNSELOR_INITIATED"], status: ["PENDING", "OVERDUE", "ACKNOWLEDGED", "IN_PROGRESS", "NEED_RECONTACT"] },
  recontact: { status: ["NEED_RECONTACT"] }, // FR-38: luôn hiện sự kiện quá hạn phản hồi
  mine: { assignee: "me", status: ["ACKNOWLEDGED", "IN_PROGRESS", "NEED_RECONTACT"] },
  closed: { status: ["CLOSED"], includeFalseSOS: true },
}

const DEFAULT_TICKET_QUERY: RequestListQuery = { ...TAB_PRESETS.active, page: 1, pageSize: 50 }
const DEFAULT_APPOINTMENT_QUERY: AppointmentListQuery = { scope: "mine", page: 1, pageSize: 50 }

interface FilterState {
  queueTab: QueueTab
  ticketQuery: RequestListQuery
  appointmentView: AppointmentView
  appointmentQuery: AppointmentListQuery

  setQueueTab: (tab: QueueTab) => void
  /** Gộp patch; đổi filter thì quay về trang 1. */
  patchTicketQuery: (patch: Partial<RequestListQuery>) => void
  resetTicketQuery: () => void
  setAppointmentView: (view: AppointmentView) => void
  patchAppointmentQuery: (patch: Partial<AppointmentListQuery>) => void
}

export const useFilterStore = create<FilterState>()(
  persist(
    (set) => ({
      queueTab: "active",
      ticketQuery: DEFAULT_TICKET_QUERY,
      appointmentView: "list",
      appointmentQuery: DEFAULT_APPOINTMENT_QUERY,

      setQueueTab: (tab) =>
        set((s) => ({ queueTab: tab, ticketQuery: { ...TAB_PRESETS[tab], q: s.ticketQuery.q, page: 1, pageSize: s.ticketQuery.pageSize } })),
      patchTicketQuery: (patch) =>
        set((s) => ({ ticketQuery: { ...s.ticketQuery, ...patch, page: patch.page ?? 1 } })),
      resetTicketQuery: () => set({ queueTab: "active", ticketQuery: DEFAULT_TICKET_QUERY }),
      setAppointmentView: (appointmentView) => set({ appointmentView }),
      patchAppointmentQuery: (patch) =>
        set((s) => ({ appointmentQuery: { ...s.appointmentQuery, ...patch, page: patch.page ?? 1 } })),
    }),
    {
      name: "ss-filters",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Không lưu từ khóa tìm kiếm (có thể là tên/mã SV).
      partialize: ({ queueTab, ticketQuery, appointmentView, appointmentQuery }) => ({
        queueTab,
        ticketQuery: { ...ticketQuery, q: undefined },
        appointmentView,
        appointmentQuery: { ...appointmentQuery, q: undefined },
      }),
    },
  ),
)
