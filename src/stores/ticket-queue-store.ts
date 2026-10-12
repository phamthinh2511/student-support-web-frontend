// TicketQueueStore - hàng đợi sự kiện trên màn hình tiếp nhận.
//
// Phân vai với TanStack Query:
//  - React Query: fetch trang đầu (GET /requests) và chi tiết (GET /requests/:id).
//  - Store này: giữ bản normalized để nhận realtime (WS/SSE) chèn/cập nhật
//    ngay lập tức (NFR-05 ≤ 5s), xử lý optimistic "Đã tiếp nhận", và tính
//    thứ tự ưu tiên theo SLA mỗi giây mà không refetch.

import { useMemo } from "react"
import { create } from "zustand"
import { compareQueueItems, getAckSla } from "@/lib/domain/sla"
import type { CounselorSummary, ID, QueueCounters, QueueRealtimeEvent, RequestListItem } from "@/types"
import { useSlaClockStore } from "./sla-clock-store"

type RealtimeStatus = "idle" | "connecting" | "open" | "reconnecting" | "closed"

interface TicketQueueState {
  byId: Record<ID, RequestListItem>
  ids: ID[]
  selectedId: ID | null
  /** Sự kiện vừa được đẩy tới mà chuyên viên chưa mở - để nhấp nháy dòng. */
  freshIds: Record<ID, true>
  /** Yêu cầu "Đã tiếp nhận" đang gửi - khóa nút để không bấm 2 lần. */
  ackInFlight: Record<ID, true>
  realtime: RealtimeStatus
  lastSyncedAt: number | null

  /** Thay toàn bộ danh sách bằng kết quả từ GET /requests. */
  hydrate: (items: RequestListItem[]) => void
  upsert: (item: RequestListItem) => void
  patch: (id: ID, patch: Partial<RequestListItem>) => void
  applyEvent: (event: QueueRealtimeEvent) => void
  select: (id: ID | null) => void
  setRealtime: (status: RealtimeStatus) => void

  /**
   * Optimistic US31. Trả về hàm rollback dùng trong onError của mutation
   * (vd 409 ALREADY_ACKNOWLEDGED).
   */
  beginAcknowledge: (id: ID, me: CounselorSummary) => () => void
  finishAcknowledge: (id: ID, serverPatch?: Partial<RequestListItem>) => void
}

const omit = <T extends Record<ID, unknown>>(obj: T, id: ID): T => {
  const next = { ...obj }
  delete next[id]
  return next
}

export const useTicketQueueStore = create<TicketQueueState>()((set, get) => ({
  byId: {},
  ids: [],
  selectedId: null,
  freshIds: {},
  ackInFlight: {},
  realtime: "idle",
  lastSyncedAt: null,

  hydrate: (items) =>
    set({
      byId: Object.fromEntries(items.map((i) => [i.requestId, i])),
      ids: items.map((i) => i.requestId),
      lastSyncedAt: Date.now(),
    }),

  upsert: (item) =>
    set((s) => ({
      byId: { ...s.byId, [item.requestId]: item },
      ids: s.byId[item.requestId] ? s.ids : [item.requestId, ...s.ids],
    })),

  patch: (id, patch) =>
    set((s) => (s.byId[id] ? { byId: { ...s.byId, [id]: { ...s.byId[id], ...patch } } } : s)),

  applyEvent: (event) => {
    const { upsert, patch, byId } = get()
    switch (event.type) {
      case "REQUEST_CREATED":
        upsert(event.payload)
        set((s) => ({ freshIds: { ...s.freshIds, [event.payload.requestId]: true } }))
        break
      case "REQUEST_UPDATED":
        upsert(event.payload)
        break
      case "REQUEST_ESCALATED":
        patch(
          event.payload.requestId,
          event.payload.level === "BACKUP"
            ? { backupNotifiedAt: event.payload.at }
            : { status: "OVERDUE", escalatedToSupervisorAt: event.payload.at },
        )
        break
      case "STUDENT_UPDATE_ADDED": {
        const cur = byId[event.payload.requestId]
        if (cur) patch(cur.requestId, { unreadStudentUpdates: cur.unreadStudentUpdates + 1 })
        break
      }
      case "CALL_LOGGED": {
        const { requestId, call } = event.payload
        const cur = byId[requestId]
        if (cur) {
          patch(requestId, {
            lastCallResult: call.result,
            hasStudentCallLog: cur.hasStudentCallLog || call.targetType === "STUDENT",
          })
        }
        break
      }
      case "ACTION_ADDED": {
        const cur = byId[event.payload.requestId]
        if (cur && event.payload.action.actionType === "INTERNAL_NOTE") {
          patch(cur.requestId, { internalNoteCount: cur.internalNoteCount + 1 })
        }
        break
      }
      // ALERT_STATUS_CHANGED: BE gửi kèm REQUEST_UPDATED có alertSummary mới.
      // NOTIFICATION: do NotificationStore xử lý.
      default:
        break
    }
  },

  select: (id) => set((s) => ({ selectedId: id, freshIds: id === null ? s.freshIds : omit(s.freshIds, id) })),

  setRealtime: (realtime) => set({ realtime }),

  beginAcknowledge: (id, me) => {
    const before = get().byId[id]
    set((s) => ({ ackInFlight: { ...s.ackInFlight, [id]: true } }))
    get().patch(id, { status: "ACKNOWLEDGED", acknowledgedAt: new Date().toISOString(), assignedTo: me })
    return () => {
      set((s) => ({ ackInFlight: omit(s.ackInFlight, id) }))
      if (before) get().upsert(before)
    }
  },

  finishAcknowledge: (id, serverPatch) => {
    set((s) => ({ ackInFlight: omit(s.ackInFlight, id) }))
    if (serverPatch) get().patch(id, serverPatch)
  },
}))

// ----------------------------- Hooks dẫn xuất ------------------------

/** Danh sách đã sắp theo ưu tiên SLA; tính lại mỗi giây theo SlaClock. */
export function useSortedQueue(filter?: (item: RequestListItem) => boolean): RequestListItem[] {
  const byId = useTicketQueueStore((s) => s.byId)
  const ids = useTicketQueueStore((s) => s.ids)
  const now = useSlaClockStore((s) => s.now)
  const config = useSlaClockStore((s) => s.config)
  return useMemo(() => {
    const items = ids.map((id) => byId[id]).filter((i): i is RequestListItem => !!i && (!filter || filter(i)))
    return items.sort(compareQueueItems(now, config))
  }, [byId, ids, now, config, filter])
}

export function useQueueCounters(myCounselorId: ID | null): QueueCounters {
  const byId = useTicketQueueStore((s) => s.byId)
  const now = useSlaClockStore((s) => s.now)
  const config = useSlaClockStore((s) => s.config)
  return useMemo(() => {
    const c: QueueCounters = { sosPending: 0, overdue: 0, needRecontact: 0, mineActive: 0, normalPending: 0 }
    for (const item of Object.values(byId)) {
      if (item.status === "CLOSED") continue
      const phase = getAckSla(item, now, config).phase
      if (phase === "ON_TIME" || phase === "BACKUP_ESCALATED" || phase === "OUT_OF_HOURS") c.sosPending++
      if (phase === "OVERDUE") c.overdue++
      if (item.status === "NEED_RECONTACT") c.needRecontact++
      if (item.assignedTo?.counselorId === myCounselorId) c.mineActive++
      if (item.source === "NORMAL" && item.status === "PENDING") c.normalPending++
    }
    return c
  }, [byId, now, config, myCounselorId])
}

/** Trạng thái SLA của một dòng - chỉ dòng chưa tiếp nhận mới re-render mỗi giây. */
export function useAckSla(item: RequestListItem) {
  const needsTick = item.source === "STUDENT_SOS" && !item.acknowledgedAt && item.status !== "CLOSED"
  const tickingNow = useSlaClockStore((s) => (needsTick ? s.now : null))
  const config = useSlaClockStore((s) => s.config)
  return getAckSla(item, tickingNow ?? useSlaClockStore.getState().now, config)
}
