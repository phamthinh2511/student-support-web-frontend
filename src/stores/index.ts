export * from "./auth-store"
export * from "./duty-shift-store"
export * from "./filter-store"
export * from "./notification-store"
export * from "./sla-clock-store"
export * from "./ticket-draft-store"
export * from "./ticket-queue-store"

import { useAuthStore } from "./auth-store"
import { useFilterStore } from "./filter-store"
import { useNotificationStore } from "./notification-store"
import { useTicketDraftStore } from "./ticket-draft-store"
import { useTicketQueueStore } from "./ticket-queue-store"

/** Gọi một lần ở client sau mount (các store persist dùng skipHydration). */
export function rehydratePersistedStores() {
  void useAuthStore.persist.rehydrate()
  void useFilterStore.persist.rehydrate()
  void useNotificationStore.persist.rehydrate()
}

/** Logout: xóa mọi state có dữ liệu sinh viên khỏi bộ nhớ. */
export function resetSessionStores() {
  useAuthStore.getState().clearSession()
  useTicketDraftStore.getState().clearAll()
  useTicketQueueStore.setState({ byId: {}, ids: [], selectedId: null, freshIds: {}, ackInFlight: {} })
  useNotificationStore.setState({ items: [], urgentToastIds: [] })
  if (typeof window !== "undefined") {
    sessionStorage.removeItem("ss-auth")
  }
}
