"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { selectCounselorId, selectUser, useAuthStore, useQueueCounters, useTicketQueueStore } from "@/stores"
import { Chip } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments } from "./use-today-appointments"

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })
const dateFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "numeric", year: "numeric" })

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
      className="nb-border-lg nb-shadow-md flex flex-col justify-between gap-4 bg-card p-4 md:flex-row md:items-center md:p-6"
    >
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Chip className="bg-canary text-[11px]">Bàn làm việc</Chip>
          {/* Thời gian tính ở client sau khi nạp dữ liệu để không lệch hydration. */}
          {ready && lastSyncedAt && (
            <span className="nb-label text-[11px] text-muted-foreground">
              {dateFmt.format(lastSyncedAt)}, cập nhật lúc {timeFmt.format(lastSyncedAt)}
            </span>
          )}
        </div>
        <h1 id="overview-title" className="text-2xl leading-tight font-bold tracking-tight md:text-[32px] md:leading-10">
          {ready && user ? (
            <>
              {greeting(new Date().getHours())}, <span translate="no">{user.displayName}</span>
            </>
          ) : (
            "Bàn làm việc"
          )}
        </h1>
        <p className="mt-1 min-h-[22px] max-w-2xl text-sm text-muted-foreground">
          {ready &&
            (sos > 0 ? (
              <>
                Có{" "}
                <strong className="text-foreground underline decoration-coral decoration-2 underline-offset-2">
                  {sos} SOS
                </strong>{" "}
                cần tiếp nhận và <strong className="text-foreground">{today.length} lịch hẹn</strong> hôm nay.
              </>
            ) : (
              <>
                Không có SOS đang chờ. Hôm nay có <strong className="text-foreground">{today.length} lịch hẹn</strong>.
              </>
            ))}
        </p>
      </div>
      <Link
        href="/tickets"
        className="nb-border nb-shadow nb-press nb-label inline-flex shrink-0 items-center gap-2 self-start bg-canary px-4 py-2.5 text-xs md:self-auto"
      >
        Mở hàng đợi
        <ArrowRight aria-hidden className="size-4" strokeWidth={2.5} />
      </Link>
    </section>
  )
}
