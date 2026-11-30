"use client"

import Link from "next/link"
import { CalendarDays } from "lucide-react"
import { APPOINTMENT_STATUS_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import type { AppointmentListItem, AppointmentStatus } from "@/types"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments, useTodayAppointmentsQuery } from "./use-today-appointments"

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })
const dayFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

const TONE: Record<AppointmentStatus, { band: string; chip: string }> = {
  PENDING: { band: "bg-secondary/50", chip: "bg-secondary-soft text-secondary-ink" },
  CONFIRMED: { band: "bg-secondary", chip: "bg-secondary-soft text-secondary-ink" },
  RESCHEDULE_REQUESTED: { band: "bg-secondary/50", chip: "border border-secondary text-secondary-ink bg-card" },
  COMPLETED: { band: "bg-primary", chip: "bg-primary-soft text-accent-foreground" },
  NO_SHOW: { band: "bg-outline", chip: "bg-surface-container text-foreground" },
  CANCELLED: { band: "bg-outline-variant", chip: "bg-surface-container text-muted-foreground" },
  EXPIRED: { band: "bg-outline-variant", chip: "bg-surface-container text-muted-foreground" },
}

export function TodayAppointments() {
  const ready = useWorkspaceReady()
  const query = useTodayAppointmentsQuery()
  const today = useTodayAppointments()

  return (
    <Panel
      id="today-appointments"
      title="Lịch hẹn hôm nay"
      icon={CalendarDays}
      iconClassName="bg-secondary-soft text-secondary-ink"
      aside={ready && <Chip className="tabular-nums">{dayFmt.format(new Date())}</Chip>}
    >
      {!ready || query.isLoading ? (
        <SkeletonRows rows={3} className="h-24 rounded-xl" />
      ) : today.length === 0 ? (
        <EmptyState title="Hôm nay chưa có lịch hẹn." href="/appointments" linkLabel="Mở khung giờ trống" />
      ) : (
        <ol className="flex flex-col gap-3">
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
  const inactive = appt.status === "CANCELLED" || appt.status === "NO_SHOW" || appt.status === "EXPIRED"

  return (
    <article className="relative overflow-hidden rounded-xl border border-line bg-card py-3 pr-3 pl-5">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", tone.band)} />
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold tabular-nums">
          {timeFmt.format(new Date(appt.startTime))} đến {timeFmt.format(new Date(appt.endTime))}
        </span>
        <Chip className={tone.chip}>{APPOINTMENT_STATUS_LABEL[appt.status]}</Chip>
      </div>
      <h3 className={cn("mt-1 truncate text-sm font-semibold", inactive && "text-muted-foreground line-through")}>
        {appt.student.fullName}
        <span className="ml-1.5 text-xs font-normal text-muted-foreground tabular-nums" translate="no">
          {appt.student.studentCode}
        </span>
      </h3>
      {appt.rescheduleNote && <p className="line-clamp-2 text-xs text-muted-foreground">Đề nghị đổi lịch: {appt.rescheduleNote}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
        <span className="flex flex-wrap gap-1.5">
          {appt.isSubstituteForMe && <Chip className="bg-secondary-soft text-secondary-ink">Bạn thay buổi</Chip>}
          {appt.needsSessionNote && <Chip className="bg-surface-container text-foreground">Chưa ghi phiên</Chip>}
        </span>
        <Link
          href={appt.needsSessionNote ? `/appointments/${appt.appointmentId}/session` : `/appointments?focus=${appt.appointmentId}`}
          className="inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft"
        >
          {appt.needsSessionNote ? "Ghi phiên" : "Chi tiết"}
        </Link>
      </div>
    </article>
  )
}
