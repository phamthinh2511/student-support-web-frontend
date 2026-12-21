"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Suspense, useMemo } from "react"
import { Siren } from "lucide-react"
import { getAckSla } from "@/lib/domain/sla"
import { clock, parseApiTime } from "@/lib/format"
import { useSlaClockStore, useTicketQueueStore } from "@/stores"
import { buttonClass } from "@/components/common/ui"

function UrgentSosBannerInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const byId = useTicketQueueStore((s) => s.byId)
  const ids = useTicketQueueStore((s) => s.ids)
  const now = useSlaClockStore((s) => s.now)
  const config = useSlaClockStore((s) => s.config)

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
  const currentTicketId = Number(searchParams.get("id") ?? 0)
  // Không che chính ca SOS duy nhất mà chuyên viên đang mở xử lý.
  if (pathname === "/tickets" && pendingSos.length === 1 && currentTicketId === top.requestId) {
    return null
  }

  const escalated = Boolean(top.escalatedToSupervisorAt || top.backupNotifiedAt)
  const sla = getAckSla(top, now, config)
  const slaText =
    sla.phase === "ON_TIME"
      ? `Còn ${clock(sla.msToBackup ?? 0)} → dự phòng`
      : sla.phase === "BACKUP_ESCALATED"
        ? `Còn ${clock(sla.msToOverdue ?? 0)} → quá hạn`
        : sla.phase === "OVERDUE"
          ? `Quá hạn · đã chờ ${clock(sla.elapsedMs)}`
          : `Kích hoạt ${clock(Math.max(0, now - parseApiTime(top.createdAt)))} trước`

  // Tách vùng sr-only không chứa đồng hồ giây để screen reader không đọc lặp mỗi 1s.
  const announcement =
    pendingSos.length === 1
      ? `Cảnh báo SOS khẩn cấp chưa có người tiếp nhận: ${top.student.fullName}${escalated ? ", đã leo thang" : ""}.`
      : `Có ${pendingSos.length} sự kiện SOS khẩn cấp chưa có người tiếp nhận. Ưu tiên: ${top.student.fullName}.`

  return (
    <div className="sticky top-16 z-20 border-b border-sos/40 bg-sos px-4 py-2.5 text-white shadow-md print:hidden md:px-8">
      <p role="alert" className="sr-only">
        {announcement}
      </p>
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/20">
            <Siren aria-hidden className="size-4 motion-safe:animate-pulse" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {pendingSos.length === 1
                ? "Cảnh báo SOS khẩn cấp chưa có người tiếp nhận"
                : `${pendingSos.length} sự kiện SOS khẩn cấp chưa có người tiếp nhận`}
            </p>
            <p className="truncate text-xs text-white/90">
              {top.student.fullName} ({top.student.studentCode}) ·{" "}
              <span className="font-semibold tabular-nums">{slaText}</span>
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

export function UrgentSosBanner() {
  return (
    <Suspense fallback={null}>
      <UrgentSosBannerInner />
    </Suspense>
  )
}
