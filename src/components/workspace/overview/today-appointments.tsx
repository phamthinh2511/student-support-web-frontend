"use client"

import Link from "next/link"
import { CalendarDays } from "lucide-react"
import { APPOINTMENT_STATUS_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import type { AppointmentListItem, AppointmentStatus } from "@/types"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments } from "./use-today-appointments"

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })
const dayFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

const TONE: Record<AppointmentStatus, { band: string; chip: string }> = {
  PENDING: { band: "border-l-canary", chip: "bg-canary" },
  CONFIRMED: { band: "border-l-mint", chip: "bg-mint" },
  RESCHEDULE_REQUESTED: { band: "border-l-lavender", chip: "bg-lavender" },
  COMPLETED: { band: "border-l-cyan", chip: "bg-cyan" },
  NO_SHOW: { band: "border-l-coral", chip: "bg-coral" },
  CANCELLED: { band: "border-l-muted-foreground", chip: "bg-muted" },
}

export function TodayAppointments() {
  const ready = useWorkspaceReady()
  const today = useTodayAppointments()

  return (
    <Panel
      id="today-appointments"
      title="Lịch hẹn hôm nay"
      icon={CalendarDays}
      aside={ready && <Chip className="bg-mint font-mono text-xs">{dayFmt.format(new Date())}</Chip>}
    >
      {!ready ? (
        <SkeletonRows rows={3} className="h-24" />
      ) : today.length === 0 ? (
        <EmptyState title="Hôm nay chưa có lịch hẹn." href="/appointments" linkLabel="Mở khung giờ trống" />
      ) : (
        <ol className="flex flex-col gap-2">
          {today.map((a) => (
            <li key={a.appointmentId}>
              <Slot appt={a} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}

function Slot({ appt }: { appt: AppointmentListItem }) {
  const tone = TONE[appt.status]
  const inactive = appt.status === "CANCELLED" || appt.status === "NO_SHOW"

  return (
    <article className={cn("nb-border-sm nb-shadow-sm border-l-[6px] bg-canvas p-2.5", tone.band)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-bold tabular-nums">
          {timeFmt.format(new Date(appt.startTime))} đến {timeFmt.format(new Date(appt.endTime))}
        </span>
        <Chip className={tone.chip}>{APPOINTMENT_STATUS_LABEL[appt.status]}</Chip>
      </div>
      <h3 className={cn("mt-1 truncate text-sm font-bold", inactive && "line-through decoration-2")}>
        {appt.student.fullName}
        <span className="ml-1.5 font-mono text-xs text-muted-foreground" translate="no">
          {appt.student.studentCode}
        </span>
      </h3>
      {appt.rescheduleNote && <p className="line-clamp-2 text-[11px] text-muted-foreground">Đề nghị đổi lịch: {appt.rescheduleNote}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-edge/30 pt-2">
        <span className="flex flex-wrap gap-1.5">
          {appt.isSubstituteForMe && <Chip className="bg-lavender">Bạn thay buổi</Chip>}
          {appt.needsSessionNote && <Chip className="bg-coral-soft text-coral-ink">Chưa ghi phiên</Chip>}
        </span>
        <Link
          href={`/appointments?focus=${appt.appointmentId}`}
          className="nb-label text-[11px] underline decoration-2 underline-offset-4 hover:bg-canary"
        >
          {appt.needsSessionNote ? "Ghi phiên" : "Chi tiết"}
        </Link>
      </div>
    </article>
  )
}
