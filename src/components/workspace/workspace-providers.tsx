"use client"

// Khởi động workspace (xem docs/state-architecture.md):
//  - rehydrate các store persist; chưa có phiên thì quay về /login,
//  - bật đồng hồ SLA dùng chung và nạp dữ liệu ban đầu. Chưa có BE nên lấy
//    thẳng từ mock; khi có API thay bằng useQuery(['requests'...]) -> hydrate.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { mockCurrentShift, mockNotifications, mockRequestList, mockRuntimeConfig } from "@/mocks"
import {
  rehydratePersistedStores,
  useAuthStore,
  useDutyShiftStore,
  useNotificationStore,
  useSlaClockStore,
  useTicketQueueStore,
} from "@/stores"

export function WorkspaceProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  const router = useRouter()

  useEffect(() => {
    rehydratePersistedStores()
    // sessionStorage đọc đồng bộ nên status đã có ngay sau rehydrate.
    if (useAuthStore.getState().status !== "authenticated") {
      const next = window.location.pathname + window.location.search
      router.replace(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`)
      return
    }
    const { backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes } = mockRuntimeConfig.config
    useSlaClockStore.getState().setConfig({ backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes })
    useDutyShiftStore.getState().setCurrent(mockCurrentShift)
    useNotificationStore.getState().hydrate(mockNotifications)
    useTicketQueueStore.getState().hydrate(mockRequestList)
    return useSlaClockStore.getState().start()
  }, [router])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

/** Store đã nạp dữ liệu chưa: trước đó các khối hiển thị skeleton (tránh lệch hydration). */
export function useWorkspaceReady() {
  return useTicketQueueStore((s) => s.lastSyncedAt !== null)
}
