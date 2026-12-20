"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { timeFmt, VN_TIME_ZONE, vnParts } from "@/lib/format"
import { selectCounselorId, selectUser, useAuthStore, useQueueCounters, useTicketQueueStore } from "@/stores"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments } from "./use-today-appointments"

const dateFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "numeric", year: "numeric", timeZone: VN_TIME_ZONE })

function greeting(hour: number) {
  if (hour < 11) return "Chào buổi sáng"
  if (hour < 14) return "Chào buổi trưa"
  if (hour < 18) return "Chào buổi chiều"
  return "Chào buổi tối"
}

export function OverviewHero() {
  const ready = useWorkspaceReady()
  const user = useAuthStore(selectUser)
  const counters = useQueueCounters(useAuthStore(selectCounselorId))
  const lastSyncedAt = useTicketQueueStore((s) => s.lastSyncedAt)
  const today = useTodayAppointments()
  const sos = counters.sosPending + counters.overdue

  return (
    <section
      aria-labelledby="overview-title"
      className="ui-glass-surface relative flex flex-col justify-between gap-5 overflow-hidden rounded-2xl border border-white/45 bg-linear-to-br from-surface-low/94 via-surface-container/92 to-surface-high/90 p-6 shadow-[0_16px_40px_rgb(2_20_24/0.3)] backdrop-blur-md md:flex-row md:items-center md:p-8"
    >
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-primary/5 blur-3xl" />
      <div className="relative min-w-0">
        {/* Thời gian tính ở client sau khi nạp dữ liệu để không lệch hydration. */}
        <p className="min-h-[18px] text-[13px] leading-[18px] font-medium text-muted-foreground first-letter:uppercase">
          {ready && lastSyncedAt && `${dateFmt.format(lastSyncedAt)}, cập nhật lúc ${timeFmt.format(lastSyncedAt)}`}
        </p>
        <h1 id="overview-title" className="mt-1 text-[26px] leading-[34px] font-semibold tracking-[-0.01em] md:text-[32px] md:leading-10">
          {ready && user ? (
            <>
              {greeting(vnParts(new Date()).hour)}, <span translate="no">{user.displayName}</span>
            </>
          ) : (
            "Bàn làm việc"
          )}
        </h1>
        <p className="mt-1 min-h-[26px] max-w-2xl text-base leading-[26px] text-muted-foreground">
          {ready &&
            (sos > 0 ? (
              <>
                Có <strong className="font-semibold text-sos">{sos} SOS</strong> cần tiếp nhận và{" "}
                <strong className="font-semibold text-foreground">{today.length} lịch hẹn</strong> hôm nay.
              </>
            ) : (
              <>
                Không có SOS đang chờ. Hôm nay có <strong className="font-semibold text-foreground">{today.length} lịch hẹn</strong>.
              </>
            ))}
        </p>
      </div>
      <Link
        href="/tickets"
        className="relative inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-md bg-primary px-5 text-[15px] font-semibold text-primary-foreground shadow-raised transition-[transform,background-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover hover:shadow-float active:scale-[0.98] motion-reduce:active:scale-100 md:self-auto"
      >
        Mở hàng đợi
        <ArrowRight aria-hidden className="size-5" />
      </Link>
    </section>
  )
}
