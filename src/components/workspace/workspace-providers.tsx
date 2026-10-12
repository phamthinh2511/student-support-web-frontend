"use client"

// Khởi động workspace (xem docs/state-architecture.md):
//  - rehydrate các store persist, bật đồng hồ SLA dùng chung,
//  - nạp dữ liệu ban đầu. Chưa có BE nên lấy thẳng từ mock; khi có API
//    thay bằng useQuery(['requests'...]) -> hydrate.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import {
  mockAuthUser,
  mockCurrentShift,
  mockNotifications,
  mockRequestList,
  mockRuntimeConfig,
} from "@/mocks"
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

  useEffect(() => {
    rehydratePersistedStores()
    const { backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes } = mockRuntimeConfig.config
    useSlaClockStore.getState().setConfig({ backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes })
    useAuthStore.getState().setSession(mockAuthUser, new Date(Date.now() + 8 * 3600_000).toISOString())
    useDutyShiftStore.getState().setCurrent(mockCurrentShift)
    useNotificationStore.getState().hydrate(mockNotifications)
    useTicketQueueStore.getState().hydrate(mockRequestList)
    return useSlaClockStore.getState().start()
  }, [])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

/** Store đã nạp dữ liệu chưa: trước đó các khối hiển thị skeleton (tránh lệch hydration). */
export function useWorkspaceReady() {
  return useTicketQueueStore((s) => s.lastSyncedAt !== null)
}
