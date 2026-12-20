"use client"

import Link from "next/link"
import { useMemo } from "react"
import { Siren } from "lucide-react"
import { clock, parseApiTime } from "@/lib/format"
import { useSlaClockStore, useTicketQueueStore } from "@/stores"
import { buttonClass } from "@/components/common/ui"

export function UrgentSosBanner() {
  const byId = useTicketQueueStore((s) => s.byId)
  const ids = useTicketQueueStore((s) => s.ids)
  const now = useSlaClockStore((s) => s.now)

  const pendingSos = useMemo(() => {
    return ids
      .map((id) => byId[id])
      .filter(
        (item) =>
          item &&
          item.source === "STUDENT_SOS" &&
          item.assignedTo === null &&
          (item.status === "PENDING" || item.status === "OVERDUE"),
      )
      .sort((a, b) => parseApiTime(a.createdAt) - parseApiTime(b.createdAt))
  }, [byId, ids])

  if (pendingSos.length === 0) return null

  const top = pendingSos[0]
  const escalated = Boolean(top.escalatedToSupervisorAt || top.backupNotifiedAt)

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-40 print:hidden md:left-auto md:right-6 md:max-w-xl"
    >
      <div className="ui-floating-banner pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sos/40 bg-sos px-4 py-3 text-white shadow-float">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/20">
            <Siren aria-hidden className="size-4 animate-pulse" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {pendingSos.length === 1
                ? "Cảnh báo SOS khẩn cấp chưa có người tiếp nhận"
                : `${pendingSos.length} sự kiện SOS khẩn cấp chưa có người tiếp nhận`}
            </p>
            <p className="truncate text-xs text-white/90">
              {top.student.fullName} ({top.student.studentCode}) · Kích hoạt{" "}
              <span className="tabular-nums">{clock(Math.max(0, now - parseApiTime(top.createdAt)))}</span> trước
              {escalated ? " · Đã leo thang" : ""}
              {top.isOutOfHours ? " · Ngoài giờ" : ""}
            </p>
          </div>
        </div>
        <Link
          href={`/tickets?id=${top.requestId}`}
          className={`${buttonClass.quiet} shrink-0 border-white/30 bg-white text-sos hover:bg-white/90`}
        >
          Xem &amp; Tiếp nhận
        </Link>
      </div>
    </div>
  )
}
