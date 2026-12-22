"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { createContext, useContext, useEffect, useState } from "react"
import { homeFor } from "@/lib/auth"
import { rehydratePersistedStores, useAuthStore } from "@/stores"
import { enableWebPush } from "@/lib/push/web-push"

const AdminReadyContext = createContext(false)

/**
 * Đã xác nhận phiên là ADMIN chưa. Khi chưa xác nhận, AdminProviders hiển thị
 * màn chờ trung tính để không nháy khung quản trị cho người chưa đăng nhập/sai vai trò.
 */
export const useAdminReady = () => useContext(AdminReadyContext)

export function AdminProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }))
  const router = useRouter()
  const ready = useAuthStore((s) => s.status === "authenticated" && s.user?.role === "ADMIN")

  useEffect(() => {
    rehydratePersistedStores()
    const { status, user } = useAuthStore.getState()
    if (status !== "authenticated" || !user) {
      const next = window.location.pathname + window.location.search
      router.replace(`/login?next=${encodeURIComponent(next)}`)
    } else if (user.role !== "ADMIN") {
      router.replace(homeFor(user.role))
    } else {
      // Quản trị viên nhận push khi SOS quá hạn mà ca trực chưa có đầu mối giám sát.
      void enableWebPush()
    }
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
      <AdminReadyContext.Provider value={ready}>
        {!ready && (
          <div className="grid min-h-[60svh] place-items-center text-sm text-muted-foreground">
            <p role="status">Đang kiểm tra quyền truy cập…</p>
          </div>
        )}
        <div hidden={!ready}>{children}</div>
      </AdminReadyContext.Provider>
    </QueryClientProvider>
  )
}
