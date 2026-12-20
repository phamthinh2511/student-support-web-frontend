"use client"

import { useQueryClient } from "@tanstack/react-query"
import { RefreshCw, WifiOff } from "lucide-react"
import { useState } from "react"
import { COUNSELOR_SOS_QUEUE_QUERY_KEY, USE_BACKEND } from "@/lib/api/counselor-sos"
import { useTicketQueueStore } from "@/stores"
import { VN_TIME_ZONE } from "@/lib/format"
import { buttonClass } from "@/components/common/ui"

const syncTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: VN_TIME_ZONE,
})

export function SosSyncErrorBanner() {
  const queryClient = useQueryClient()
  const realtime = useTicketQueueStore((s) => s.realtime)
  const lastSyncedAt = useTicketQueueStore((s) => s.lastSyncedAt)
  const [retrying, setRetrying] = useState(false)

  if (!USE_BACKEND || realtime !== "reconnecting") return null

  async function handleRetry() {
    setRetrying(true)
    try {
      await queryClient.refetchQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-30 print:hidden md:left-auto md:right-6 md:max-w-xl"
    >
      <div className="ui-floating-banner pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sos/30 bg-sos-soft px-4 py-2.5 text-sos-ink shadow-float">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sos/15 text-sos-ink">
            <WifiOff aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              Mất kết nối đồng bộ hàng đợi SOS — dữ liệu hiển thị có thể đã cũ. Hệ thống đang tự động thử kết nối lại…
            </p>
            {lastSyncedAt !== null && (
              <p className="text-xs font-medium tabular-nums">
                Đồng bộ gần nhất lúc {syncTimeFmt.format(new Date(lastSyncedAt))}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={retrying}
          onClick={() => void handleRetry()}
          className={`${buttonClass.rowQuiet} shrink-0 border-sos/30 bg-card text-sos-ink hover:bg-card/90`}
        >
          <RefreshCw aria-hidden className={`mr-1.5 size-3.5 shrink-0 ${retrying ? "motion-safe:animate-spin" : ""}`} />
          <span className="inline-grid">
            <span className={`col-start-1 row-start-1 ${retrying ? "invisible" : ""}`}>Thử kết nối lại</span>
            <span className={`col-start-1 row-start-1 ${retrying ? "" : "invisible"}`}>Đang thử lại…</span>
          </span>
        </button>
      </div>
    </div>
  )
}
