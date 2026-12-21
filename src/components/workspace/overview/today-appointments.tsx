"use client"

import Link from "next/link"
import { CalendarDays } from "lucide-react"
import { dateFmt as dayFmt, parseApiDate, timeFmt } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AppointmentListItem, AppointmentStatus } from "@/types"
import { buttonClass, Notice } from "@/components/common/ui"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { AppointmentStatusChip } from "../status"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments, useTodayAppointmentsQuery } from "./use-today-appointments"

const BAND: Record<AppointmentStatus, string> = {
  PENDING: "bg-amber-400",
  CONFIRMED: "bg-primary",
  RESCHEDULE_REQUESTED: "bg-amber-400",
  COMPLETED: "bg-slate-300",
  NO_SHOW: "bg-secondary",
  CANCELLED: "bg-slate-300",
  EXPIRED: "bg-slate-300",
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
      ) : query.isError ? (
        <div className="space-y-2.5">
          <Notice tone="error">Không tải được lịch hẹn hôm nay.</Notice>
          <button type="button" onClick={() => void query.refetch()} className={buttonClass.rowQuiet}>
            Thử lại
          </button>
        </div>
      ) : today.length === 0 ? (
        <EmptyState title="Hôm nay chưa có lịch hẹn." href="/schedule" linkLabel="Mở thêm khung giờ" />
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
  const inactive = appt.status === "CANCELLED" || appt.status === "NO_SHOW" || appt.status === "EXPIRED"

  return (
    <article className="ui-surface-hover relative overflow-hidden rounded-xl border border-line bg-card py-3 pr-3 pl-5">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", BAND[appt.status])} />
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold tabular-nums">
          {timeFmt.format(parseApiDate(appt.startTime))} đến {timeFmt.format(parseApiDate(appt.endTime))}
        </span>
        <AppointmentStatusChip status={appt.status} />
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
          {appt.isSubstituteForMe && <Chip className="bg-secondary-soft text-secondary-ink">Hỗ trợ thay</Chip>}
          {appt.needsSessionNote && <Chip className="bg-surface-container text-foreground">Chưa ghi phiên</Chip>}
        </span>
        <Link
          href={appt.needsSessionNote ? `/appointments/${appt.appointmentId}/session` : `/appointments?highlight=${appt.appointmentId}`}
          aria-label={appt.needsSessionNote ? `Ghi phiên tham vấn cho ${appt.student.fullName}` : `Xem chi tiết lịch hẹn của ${appt.student.fullName}`}
          className="inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft"
        >
          {appt.needsSessionNote ? "Ghi phiên" : "Chi tiết"}
        </Link>
      </div>
    </article>
  )
}
