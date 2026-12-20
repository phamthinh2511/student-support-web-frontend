"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Info } from "lucide-react"
import { useRef, useState } from "react"
import { addDays, dayLabel, fromISODate, hhmm, mondayOf, parseApiDate, parseApiTime, timeFmt, toISODate, vnCellStartMs, vnParts } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  COUNSELOR_APPOINTMENTS_QUERY_KEY,
  COUNSELOR_SCHEDULE_CONFIG_QUERY_KEY,
  COUNSELOR_SCHEDULE_QUERY_KEY,
  counselorAppointmentsApi,
  type CreateAvailabilityPayload,
} from "@/lib/api/appointments"
import type { MyDutyShiftView, WeekSlotView } from "@/mocks"
import type { ApiError, AppointmentStatus } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const DEFAULT_OPEN_DAYS = [1, 2, 3, 4, 5, 6]

const LEGEND = [
  { label: "Suất trống", tone: "bg-primary-soft" },
  { label: "Đã đặt", tone: "bg-primary" },
  { label: "Chờ xác nhận", tone: "bg-amber-100" },
  { label: "Hoàn thành", tone: "bg-surface-container" },
  { label: "Ca trực SOS", tone: "bg-sos-soft" },
]

const BOOKING_STYLE: Record<AppointmentStatus, { tone: string; label: string; href: string }> = {
  CONFIRMED: { tone: "bg-primary text-primary-foreground hover:bg-primary-hover", label: "Đã xác nhận", href: "/appointments" },
  PENDING: { tone: "bg-amber-100 text-amber-900 hover:bg-amber-200", label: "Chờ xác nhận", href: "/appointments" },
  RESCHEDULE_REQUESTED: { tone: "bg-secondary-soft text-secondary-ink hover:bg-secondary-soft/70", label: "Đề nghị đổi lịch", href: "/appointments" },
  COMPLETED: { tone: "bg-surface-container text-foreground hover:bg-surface-high", label: "Hoàn thành", href: "/appointments" },
  NO_SHOW: { tone: "bg-sos-soft/70 text-sos-ink hover:bg-sos-soft", label: "Vắng mặt", href: "/appointments" },
  EXPIRED: { tone: "bg-surface-low text-muted-foreground hover:bg-surface-container", label: "Hết hạn", href: "/appointments" },
  CANCELLED: { tone: "bg-surface-low text-muted-foreground", label: "Đã hủy", href: "/appointments" },
}

type Errors = Partial<Record<"date" | "from" | "to" | "location", string>>

export function ScheduleView() {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const { params, set } = useSearchParamState()
  const weekParam = params.get("week")
  const monday = mondayOf(weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? fromISODate(weekParam) : new Date())
  const from = toISODate(addDays(monday, 0))
  const to = toISODate(addDays(monday, 6))

  const scheduleConfig = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_SCHEDULE_CONFIG_QUERY_KEY,
    queryFn: () => counselorAppointmentsApi.getScheduleConfig(),
    staleTime: 5 * 60_000,
  })

  const week = useQuery({
    enabled: ready,
    queryKey: [...COUNSELOR_SCHEDULE_QUERY_KEY, from],
    queryFn: () => counselorAppointmentsApi.listWeekSchedule(from, to),
    placeholderData: (prev) => prev,
  })

  // Ngày mở cửa từ cấu hình hệ thống (mặc định T2–T7 nếu Service_Hours trống), cộng thêm ngày có suất thực tế (vd CN).
  const configuredDays = scheduleConfig.data?.serviceHours.length
    ? scheduleConfig.data.serviceHours.map((h) => h.dayOfWeek)
    : DEFAULT_OPEN_DAYS
  const openDays = new Set<number>(configuredDays)
  for (const s of week.data?.slots ?? []) {
    const d = vnParts(parseApiDate(s.startTime)).weekday
    openDays.add(d === 0 ? 7 : d)
  }
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((_, i) => openDays.has(i + 1))

  const slotHours = (week.data?.slots ?? []).map((s) => vnParts(parseApiDate(s.startTime)).hour)
  const minHour = slotHours.length > 0 ? Math.min(7, ...slotHours) : 7
  const maxHour = slotHours.length > 0 ? Math.max(17, ...slotHours) : 17
  const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i)

  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [removing, setRemoving] = useState<WeekSlotView | null>(null)
  // Mốc "đã qua" của lưới; không cần chính xác từng giây.
  const [now] = useState(() => Date.now())
  const formRef = useRef<HTMLFormElement>(null)

  const create = useMutation<{ created: number }, ApiError, CreateAvailabilityPayload>({
    mutationFn: (v) => counselorAppointmentsApi.createAvailability(v),
    onSuccess: ({ created }, v) => {
      setErrors({})
      setMessage({ tone: "success", text: `Đã mở ${created} suất ngày ${dayLabel(fromISODate(v.date))}.` })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
      const target = toISODate(mondayOf(fromISODate(v.date)))
      if (target !== from) set({ week: target })
    },
    onError: (err) => {
      const next: Errors = {}
      const mapField = (k: string): keyof Errors | null => {
        if (k === "date") return "date"
        if (k === "from" || k === "startTime") return "from"
        if (k === "to" || k === "endTime") return "to"
        if (k === "location") return "location"
        return null
      }
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) {
        const mapped = mapField(k)
        if (mapped) next[mapped] = v[0]
      }
      setErrors(next)
      setMessage({ tone: "error", text: err.message })
    },
  })

  const remove = useMutation<unknown, ApiError, WeekSlotView>({
    mutationFn: (slot) => counselorAppointmentsApi.deleteAvailability(slot.availabilityId),
    onSuccess: (_, slot) => {
      setMessage({ tone: "success", text: `Đã xóa suất ${dayLabel(parseApiDate(slot.startTime))} lúc ${timeFmt.format(parseApiDate(slot.startTime))}.` })
      setRemoving(null)
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
    },
    onError: (err) => {
      setMessage({ tone: "error", text: err.message })
      setRemoving(null)
    },
  })

  /** Bấm ô trống trên lưới: điền sẵn biểu mẫu. */
  function prefill(day: Date, hour: number) {
    const form = formRef.current
    if (!form) return
    const pad = (n: number) => String(n).padStart(2, "0")
    ;(form.elements.namedItem("date") as HTMLInputElement).value = toISODate(day)
    ;(form.elements.namedItem("from") as HTMLInputElement).value = `${pad(hour)}:00`
    ;(form.elements.namedItem("to") as HTMLInputElement).value = `${pad(hour + 1)}:00`
    setMessage(null)
    form.scrollIntoView({ block: "nearest", behavior: "smooth" })
    ;(form.elements.namedItem("to") as HTMLInputElement).focus({ preventScroll: true })
  }

  return (
    <>
      <PageHeader
        title="Lịch làm việc"
        actions={
          <>
            <button type="button" className={buttonClass.quiet} onClick={() => set({ week: toISODate(addDays(monday, -7)) })}>
              <ChevronLeft aria-hidden className="size-4" />
              Tuần trước
            </button>
            <button type="button" className={buttonClass.quiet} onClick={() => set({ week: toISODate(addDays(monday, 7)) })}>
              Tuần sau
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-12">
        <Card className="space-y-4 2xl:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ul className="flex flex-wrap gap-4 text-xs font-medium text-muted-foreground">
              {LEGEND.map((l) => (
                <li key={l.label} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-3.5 rounded", l.tone)} />
                  {l.label}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground tabular-nums">
              {dayLabel(days[0] ?? monday)} – {dayLabel(days.at(-1) ?? monday)}
            </p>
          </div>

          {week.isError && !week.data ? (
            <Notice tone="error">{(week.error as unknown as ApiError)?.message ?? "Không thể tải lịch làm việc."}</Notice>
          ) : !week.data ? (
            <SkeletonRows rows={6} className="h-9" />
          ) : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[600px] table-fixed border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th scope="col" className="w-12">
                      <span className="sr-only">Giờ</span>
                    </th>
                    {days.map((d) => (
                      <th
                        key={d.toISOString()}
                        scope="col"
                        className={cn("pb-1.5 text-center font-semibold", toISODate(d) === toISODate(new Date()) && "text-primary")}
                      >
                        {dayLabel(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {hours.map((h) => (
                    <tr key={h}>
                      <th scope="row" className="align-top pt-2 text-left text-xs font-medium text-muted-foreground tabular-nums">
                        {String(h).padStart(2, "0")}:00
                      </th>
                      {days.map((d) => (
                        <td key={d.toISOString()} className="p-0 align-top">
                          <Cell
                            day={d}
                            hour={h}
                            now={now}
                            slots={week.data.slots}
                            shifts={week.data.shifts}
                            onEmpty={() => prefill(d, h)}
                            onRemove={setRemoving}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Thêm khung giờ làm việc" className="2xl:col-span-3">
          <form
            ref={formRef}
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const v: CreateAvailabilityPayload = {
                date: String(data.get("date") ?? ""),
                from: String(data.get("from") ?? ""),
                to: String(data.get("to") ?? ""),
                location: String(data.get("location") ?? ""),
              }
              const next: Errors = {}
              if (!v.date) next.date = "Chọn ngày."
              if (!v.from) next.from = "Chọn giờ bắt đầu."
              if (!v.to) next.to = "Chọn giờ kết thúc."
              if (v.from && v.to && v.to <= v.from) next.to = "Giờ kết thúc phải sau giờ bắt đầu."
              setErrors(next)
              if (Object.keys(next).length) return
              create.mutate(v)
            }}
          >
            <Field id="slot-date" label="Ngày" error={errors.date}>
              <input {...describedBy("slot-date", errors.date)} name="date" type="date" min={toISODate(new Date())} className={controlClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="slot-from" label="Từ" error={errors.from}>
                <input {...describedBy("slot-from", errors.from)} name="from" type="time" step={900} defaultValue="13:00" className={controlClass} />
              </Field>
              <Field id="slot-to" label="Đến" error={errors.to}>
                <input {...describedBy("slot-to", errors.to)} name="to" type="time" step={900} defaultValue="16:00" className={controlClass} />
              </Field>
            </div>
            <Field id="slot-location" label="Địa điểm (tùy chọn)" error={errors.location}>
              <input
                {...describedBy("slot-location", errors.location)}
                name="location"
                type="text"
                placeholder="Ví dụ: Phòng A1.204"
                className={controlClass}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Khung giờ được chia thành suất theo thời lượng buổi{" "}
              <b className="tabular-nums">{scheduleConfig.data?.sessionDurationMinutes ?? 50}</b> phút do đơn vị cấu hình.
            </p>
            <div aria-live="polite" className="empty:hidden">
              {message && <Notice tone={message.tone}>{message.text}</Notice>}
            </div>
            <button type="submit" disabled={create.isPending} className={cn(buttonClass.primary, "w-full")}>
              {create.isPending ? "Đang thêm…" : "Thêm khung giờ"}
            </button>
          </form>
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
            Không thể xóa khung giờ đã có lịch hẹn hiệu lực. Hủy lịch hẹn trước để mở lại suất.
          </p>
        </Card>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title="Xóa suất trống?"
        description={removing && `Sinh viên sẽ không đặt được suất ${dayLabel(parseApiDate(removing.startTime))} lúc ${timeFmt.format(parseApiDate(removing.startTime))}.`}
        confirmLabel="Xóa suất"
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
    </>
  )
}

const cellBase = "flex min-h-9 w-full flex-col justify-center rounded-md px-2 py-1 text-left text-xs leading-tight font-medium"

function Cell({
  day,
  hour,
  now,
  slots,
  shifts,
  onEmpty,
  onRemove,
}: {
  day: Date
  hour: number
  now: number
  slots: WeekSlotView[]
  shifts: MyDutyShiftView[]
  onEmpty: () => void
  onRemove: (slot: WeekSlotView) => void
}) {
  const cellStart = vnCellStartMs(day, hour)
  const cellEnd = cellStart + 3600_000
  const cellSlots = slots
    .filter((s) => {
      const t = parseApiTime(s.startTime)
      return t >= cellStart && t < cellEnd
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
  const past = cellEnd <= now
  const shift = shifts.find((s) => parseApiTime(s.startTime) < cellEnd && cellStart < parseApiTime(s.endTime))

  if (cellSlots.length > 0) {
    return (
      <div className="flex flex-col gap-1">
        {shift && (
          <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] leading-tight font-semibold bg-sos-soft text-sos-ink", past && "opacity-60")}>
            Ca trực SOS{shift.role === "BACKUP" ? " · dự phòng" : ""}
          </span>
        )}
        {cellSlots.map((slot) => {
          const at = vnParts(parseApiDate(slot.startTime)).minute !== 0 ? `${hhmm(slot.startTime)} · ` : ""
          const slotPast = parseApiTime(slot.endTime) <= now
          const loc = slot.location?.trim() || null
          if (slot.booking) {
            const b = slot.booking
            const meta = BOOKING_STYLE[b.status]
            const href = b.status === "COMPLETED" ? `/appointments/${b.appointmentId}/session` : meta.href
            return (
              <Link
                key={slot.availabilityId}
                href={href}
                title={loc ? `${b.studentName} · ${meta.label} · ${loc}` : `${b.studentName} · ${meta.label}`}
                className={cn(cellBase, meta.tone, "transition-colors")}
              >
                <span className="w-full truncate">
                  {at}
                  <span translate="no">{b.studentName}</span>&nbsp;· {meta.label}
                </span>
                {loc && <span className="w-full truncate text-xs font-normal opacity-85">{loc}</span>}
              </Link>
            )
          }
          return slotPast ? (
            <span
              key={slot.availabilityId}
              title={loc ? `Trống (đã qua) · ${loc}` : undefined}
              className={cn(cellBase, "bg-primary-soft/50 text-muted-foreground")}
            >
              <span className="w-full truncate">{at}Trống (đã qua)</span>
              {loc && <span className="w-full truncate text-xs font-normal opacity-80">{loc}</span>}
            </span>
          ) : (
            <button
              key={slot.availabilityId}
              type="button"
              onClick={() => onRemove(slot)}
              title={loc ? `Suất trống · ${loc}` : undefined}
              aria-label={`Suất trống ${dayLabel(day)} ${hhmm(slot.startTime)}${loc ? ` tại ${loc}` : ""}, bấm để xóa`}
              className={cn(cellBase, "bg-primary-soft font-semibold text-accent-foreground transition-colors hover:ring-1 hover:ring-primary")}
            >
              <span className="w-full truncate">{at}Trống</span>
              {loc && <span className="w-full truncate text-xs font-normal opacity-85">{loc}</span>}
            </button>
          )
        })}
      </div>
    )
  }

  if (shift) {
    return (
      <span className={cn(cellBase, "bg-sos-soft font-semibold text-sos-ink", past && "opacity-60")}>
        Ca trực SOS{shift.role === "BACKUP" ? " · dự phòng" : ""}
      </span>
    )
  }
  if (past) return <span aria-hidden className={cn(cellBase, "bg-surface-low/60")} />
  return (
    <button
      type="button"
      onClick={onEmpty}
      aria-label={`Mở khung giờ ${dayLabel(day)} ${String(hour).padStart(2, "0")}:00`}
      className={cn(cellBase, "border border-dashed border-line text-transparent transition-colors hover:border-primary hover:text-primary")}
    >
      + Mở suất
    </button>
  )
}
