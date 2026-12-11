"use client"

// Khởi động workspace (xem docs/state-architecture.md):
//  - rehydrate các store persist; chưa có phiên thì quay về /login,
//  - bật đồng hồ SLA dùng chung và nạp dữ liệu ban đầu. Chưa có BE nên lấy
//    thẳng từ mock; khi có API thay bằng useQuery(['requests'...]) -> hydrate.

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { homeFor } from "@/lib/auth"
import {
  COUNSELOR_CURRENT_SHIFT_QUERY_KEY,
  COUNSELOR_RUNTIME_CONFIG_QUERY_KEY,
  counselorShiftsApi,
} from "@/lib/api/admin-shifts"
import { COUNSELOR_SOS_QUEUE_QUERY_KEY, counselorSosApi, USE_BACKEND } from "@/lib/api/counselor-sos"
import { processIncomingSosAlerts, useSosAlertPrefs } from "@/lib/sos-alert-effects"
import { enableWebPush } from "@/lib/push/web-push"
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
    const { status, user } = useAuthStore.getState()
    if (status !== "authenticated" || !user) {
      const next = window.location.pathname + window.location.search
      router.replace(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`)
      return
    }
    // Quản trị viên không truy cập nội dung tham vấn: chuyển sang khu quản trị.
    if (user.role !== "COUNSELOR") {
      router.replace(homeFor(user.role))
      return
    }
    const { backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes } = mockRuntimeConfig.config
    useSlaClockStore.getState().setConfig({ backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes })
    if (!USE_BACKEND) {
      useDutyShiftStore.getState().setCurrent(mockCurrentShift)
      useNotificationStore.getState().hydrate(mockNotifications)
      useTicketQueueStore.getState().hydrate(mockRequestList)
    }
    void enableWebPush()
    return useSlaClockStore.getState().start()
  }, [router])

  // Phiên bị xóa giữa chừng (refresh token hết hạn, bị khóa tài khoản…): quay về đăng nhập.
  const signedOut = useAuthStore((s) => s.status === "unauthenticated")
  useEffect(() => {
    if (!signedOut) return
    const next = window.location.pathname + window.location.search
    router.replace(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`)
  }, [signedOut, router])

  return (
    <QueryClientProvider client={queryClient}>
      {USE_BACKEND && <SosPollingBridge />}
      {children}
    </QueryClientProvider>
  )
}

function SosPollingBridge() {
  const ready = useCounselorReady()
  const soundEnabled = useSosAlertPrefs((s) => s.soundEnabled)
  const syncNotificationPermission = useSosAlertPrefs((s) => s.syncNotificationPermission)
  const baseTitleRef = useRef<string | null>(null)

  useEffect(() => {
    syncNotificationPermission()
  }, [syncNotificationPermission])

  const runtimeConfigQuery = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_RUNTIME_CONFIG_QUERY_KEY,
    queryFn: () => counselorShiftsApi.getRuntimeConfig(),
    staleTime: 60_000,
  })

  useEffect(() => {
    const cfg = runtimeConfigQuery.data?.config
    if (!cfg) return
    useSlaClockStore.getState().setConfig({
      backupEscalationMinutes: cfg.backupEscalationMinutes,
      overdueMinutes: cfg.overdueMinutes,
      contactResponseDeadlineMinutes: cfg.contactResponseDeadlineMinutes,
    })
  }, [runtimeConfigQuery.data])

  const currentShiftQuery = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_CURRENT_SHIFT_QUERY_KEY,
    queryFn: () => counselorShiftsApi.getCurrentShift(),
    refetchInterval: 60_000,
  })

  useEffect(() => {
    if (currentShiftQuery.data) {
      useDutyShiftStore.getState().setCurrent(currentShiftQuery.data)
    }
  }, [currentShiftQuery.data])

  const query = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY,
    queryFn: () => counselorSosApi.getQueue(),
    refetchInterval: 3500,
    refetchIntervalInBackground: true,
  })

  useEffect(() => {
    if (!ready) return
    const setRealtime = useTicketQueueStore.getState().setRealtime
    if (query.isError) setRealtime("reconnecting")
    else if (query.isSuccess) setRealtime("open")
    else if (query.isPending) setRealtime("connecting")
  }, [ready, query.isError, query.isSuccess, query.isPending])

  useEffect(() => {
    if (!query.data) return
    useTicketQueueStore.getState().hydrate(query.data.items)
    processIncomingSosAlerts(query.data.items, soundEnabled)

    const pendingCount = query.data.items.filter(
      (i) => i.assignedTo === null && (i.status === "PENDING" || i.status === "OVERDUE"),
    ).length
    if (typeof document !== "undefined") {
      if (baseTitleRef.current === null) {
        baseTitleRef.current = document.title.replace(/^\(\d+\)\s+Cần tiếp nhận SOS\s+\|\s+/, "")
      }
      document.title =
        pendingCount > 0 ? `(${pendingCount}) Cần tiếp nhận SOS | ${baseTitleRef.current}` : baseTitleRef.current
    }
  }, [query.data, soundEnabled])

  return null
}

/**
 * Đã xác nhận phiên là chuyên viên chưa. Mọi query dữ liệu sinh viên đặt
 * `enabled: ready` để vai trò khác không tải được (BE vẫn kiểm tra lại).
 */
export function useCounselorReady() {
  return useAuthStore((s) => s.status === "authenticated" && s.user?.role === "COUNSELOR")
}

/** Store đã nạp dữ liệu chưa: trước đó các khối hiển thị skeleton (tránh lệch hydration). */
export function useWorkspaceReady() {
  return useTicketQueueStore((s) => s.lastSyncedAt !== null)
}
