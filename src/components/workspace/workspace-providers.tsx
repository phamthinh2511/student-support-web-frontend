"use client"

// Khởi động workspace (xem docs/state-architecture.md):
//  - rehydrate các store persist; chưa có phiên thì quay về /login,
//  - bật đồng hồ SLA dùng chung và nạp dữ liệu ban đầu. Chưa có BE nên lấy
//    thẳng từ mock; khi có API thay bằng useQuery(['requests'...]) -> hydrate.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { homeFor } from "@/lib/auth"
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
    useDutyShiftStore.getState().setCurrent(mockCurrentShift)
    useNotificationStore.getState().hydrate(mockNotifications)
    useTicketQueueStore.getState().hydrate(mockRequestList)
    return useSlaClockStore.getState().start()
  }, [router])

  // Phiên bị xóa giữa chừng (refresh token hết hạn, bị khóa tài khoản…): quay về đăng nhập.
  const signedOut = useAuthStore((s) => s.status === "unauthenticated")
  useEffect(() => {
    if (!signedOut) return
    const next = window.location.pathname + window.location.search
    router.replace(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`)
  }, [signedOut, router])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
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
