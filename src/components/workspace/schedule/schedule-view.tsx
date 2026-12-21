"use client"

import { Drawer } from "@base-ui/react/drawer"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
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
import { useSlaClockStore } from "@/stores"
import type { ApiError, AppointmentStatus } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const DEFAULT_OPEN_DAYS = [1, 2, 3, 4, 5, 6]

const LEGEND = [
  { label: "Suất trống", tone: "bg-primary-soft border border-primary/25" },
  { label: "Đã xác nhận", tone: "bg-primary" },
  { label: "Chờ xử lý", tone: "bg-amber-100 ring-1 ring-amber-300" },
  { label: "Đã qua / Đóng / Vắng", tone: "bg-slate-100 ring-1 ring-slate-200" },
  { label: "Ca trực SOS", tone: "border-l-2 border-sos bg-sos-soft/70" },
]

// 4 họ màu nhất quán khớp 100% với LEGEND (không tô đỏ NO_SHOW để tránh nhầm SOS).
const BOOKING_STYLE: Record<AppointmentStatus, { tone: string; label: string }> = {
  CONFIRMED: { tone: "bg-primary text-primary-foreground hover:bg-primary-hover", label: "Đã xác nhận" },
  PENDING: { tone: "bg-amber-50 text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100", label: "Chờ xác nhận" },
  RESCHEDULE_REQUESTED: { tone: "bg-amber-50 text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100", label: "Xin đổi lịch" },
  COMPLETED: { tone: "bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200/80", label: "Hoàn thành" },
  NO_SHOW: { tone: "bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200/80", label: "Vắng hẹn" },
  EXPIRED: { tone: "bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200/80", label: "Hết hạn" },
  CANCELLED: { tone: "bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200/80", label: "Đã hủy" },
}

type Errors = Partial<Record<"date" | "from" | "to" | "location", string>>

function parseMinutes(hhmmStr: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmmStr)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

function previewSlots(from: string, to: string, durationMinutes: number): { count: number; labels: string[] } {
  const start = parseMinutes(from)
  const end = parseMinutes(to)
  if (start === null || end === null || end <= start || durationMinutes <= 0) return { count: 0, labels: [] }
  const labels: string[] = []
  let cursor = start
  while (cursor + durationMinutes <= end && labels.length < 24) {
    const h = String(Math.floor(cursor / 60)).padStart(2, "0")
    const m = String(cursor % 60).padStart(2, "0")
    labels.push(`${h}:${m}`)
    cursor += durationMinutes
  }
  return { count: labels.length, labels }
}

const pad2 = (n: number) => String(n).padStart(2, "0")

export function ScheduleView() {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const { params, set } = useSearchParamState()
  const nowMinute = useSlaClockStore((s) => Math.floor(s.now / 60_000))
  const now = nowMinute * 60_000

  const weekParam = params.get("week")
  const monday = mondayOf(weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? fromISODate(weekParam) : new Date())
  const from = toISODate(addDays(monday, 0))
  const to = toISODate(addDays(monday, 6))
  const todayISO = toISODate(new Date(now))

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

  const [createOpen, setCreateOpen] = useState(false)
  const [slotDate, setSlotDate] = useState(todayISO)
  const [slotFrom, setSlotFrom] = useState("13:00")
  const [slotTo, setSlotTo] = useState("16:00")
  const [slotLocation, setSlotLocation] = useState("")
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<WeekSlotView | null>(null)

  const durationMinutes = scheduleConfig.data?.sessionDurationMinutes ?? 50
  const preview = useMemo(() => previewSlots(slotFrom, slotTo, durationMinutes), [slotFrom, slotTo, durationMinutes])
  const overlapsShift = useMemo(() => {
    const startMin = parseMinutes(slotFrom)
    const endMin = parseMinutes(slotTo)
    if (!slotDate || startMin === null || endMin === null || endMin <= startMin) return false
    const dayObj = fromISODate(slotDate)
    const startMs = vnCellStartMs(dayObj, 0) + startMin * 60_000
    const endMs = vnCellStartMs(dayObj, 0) + endMin * 60_000
    return (week.data?.shifts ?? []).some((sh) => parseApiTime(sh.startTime) < endMs && startMs < parseApiTime(sh.endTime))
  }, [slotDate, slotFrom, slotTo, week.data?.shifts])

  const create = useMutation<{ created: number }, ApiError, CreateAvailabilityPayload>({
    mutationFn: (v) => counselorAppointmentsApi.createAvailability(v),
    onSuccess: ({ created }, v) => {
      setErrors({})
      setFormError(null)
      setCreateOpen(false)
      toast.success(`Đã mở ${created} suất ngày ${dayLabel(fromISODate(v.date))}.`)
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
      setFormError(err.message)
    },
  })

  const remove = useMutation<unknown, ApiError, WeekSlotView>({
    mutationFn: (slot) => counselorAppointmentsApi.deleteAvailability(slot.availabilityId),
    onSuccess: (_, slot) => {
      toast.success(`Đã xóa suất ${dayLabel(parseApiDate(slot.startTime))} lúc ${timeFmt.format(parseApiDate(slot.startTime))}.`)
      setRemoving(null)
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
    },
    onError: (err) => {
      toast.error(err.message || "Không xóa được suất trống.")
      setRemoving(null)
    },
  })

  function openCreateDrawer(day?: Date, hour?: number) {
    setErrors({})
    setFormError(null)
    setSlotDate(day ? toISODate(day) : todayISO)
    if (hour !== undefined) {
      const startH = Math.min(22, hour)
      setSlotFrom(`${pad2(startH)}:00`)
      setSlotTo(`${pad2(startH + 1)}:00`)
    } else {
      setSlotFrom("13:00")
      setSlotTo("16:00")
    }
    setCreateOpen(true)
  }

  function shiftsForDay(day: Date): MyDutyShiftView[] {
    const start = vnCellStartMs(day, 0)
    const end = vnCellStartMs(day, 24)
    return (week.data?.shifts ?? []).filter((s) => parseApiTime(s.startTime) < end && start < parseApiTime(s.endTime))
  }

  return (
    <>
      <PageHeader
        title="Lịch làm việc"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-line bg-card p-0.5 shadow-card">
              <button
                type="button"
                aria-label="Tuần trước"
                className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
                onClick={() => set({ week: toISODate(addDays(monday, -7)) })}
              >
                <ChevronLeft aria-hidden className="size-4" />
                <span className="hidden sm:inline">Tuần trước</span>
              </button>
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-md px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-low"
                onClick={() => set({ week: null })}
              >
                Tuần này
              </button>
              <button
                type="button"
                aria-label="Tuần sau"
                className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
                onClick={() => set({ week: toISODate(addDays(monday, 7)) })}
              >
                <span className="hidden sm:inline">Tuần sau</span>
                <ChevronRight aria-hidden className="size-4" />
              </button>
            </div>

            <Link href="/appointments" className={buttonClass.quiet}>
              <CalendarDays aria-hidden className="size-4" />
              Lịch hẹn
            </Link>
            <button type="button" onClick={() => openCreateDrawer()} className={buttonClass.primary}>
              <Plus aria-hidden className="size-4" />
              Thêm khung giờ
            </button>
          </div>
        }
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-muted-foreground">
            {LEGEND.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-3 rounded-sm", l.tone)} />
                {l.label}
              </li>
            ))}
          </ul>
          <p className="text-xs font-semibold text-foreground tabular-nums">
            {dayLabel(days[0] ?? monday)} – {dayLabel(days.at(-1) ?? monday)}
          </p>
        </div>

        {week.isError && !week.data ? (
          <Notice tone="error">{(week.error as unknown as ApiError)?.message ?? "Không thể tải lịch làm việc."}</Notice>
        ) : !week.data ? (
          <SkeletonRows rows={6} className="h-9" />
        ) : (
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[680px] table-fixed border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 z-10 w-12 bg-card pb-2">
                    <span className="sr-only">Giờ</span>
                  </th>
                  {days.map((d) => {
                    const iso = toISODate(d)
                    const isToday = iso === todayISO
                    const dayShifts = shiftsForDay(d)
                    return (
                      <th key={d.toISOString()} scope="col" className="pb-2 align-top text-center">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            isToday ? "bg-primary text-primary-foreground" : "text-foreground",
                          )}
                        >
                          {dayLabel(d)}
                        </span>
                        {dayShifts.length > 0 && (
                          <div className="mt-1 flex flex-col gap-0.5">
                            {dayShifts.map((sh) => {
                              const ended = parseApiTime(sh.endTime) <= now
                              return (
                                <span
                                  key={sh.shiftId ?? sh.startTime}
                                  className={cn(
                                    "mx-auto max-w-full truncate rounded px-1.5 py-0.5 text-xs font-medium tabular-nums",
                                    ended ? "bg-slate-100 text-slate-600" : "bg-sos-soft text-sos-ink",
                                  )}
                                  title={`Ca trực SOS ${hhmm(sh.startTime)}–${hhmm(sh.endTime)}${sh.role === "BACKUP" ? " (dự phòng)" : ""}`}
                                >
                                  Trực {hhmm(sh.startTime)}–{hhmm(sh.endTime)}
                                  {sh.role === "BACKUP" ? " · DP" : ""}
                                </span>
                              )
                            })}
                          </div>
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {hours.map((h) => (
                  <tr key={h}>
                    <th scope="row" className="sticky left-0 z-10 bg-card pt-2 text-left align-top text-xs font-medium text-muted-foreground tabular-nums">
                      {pad2(h)}:00
                    </th>
                    {days.map((d) => (
                      <td key={d.toISOString()} className="p-0 align-top">
                        <Cell
                          day={d}
                          hour={h}
                          now={now}
                          slots={week.data.slots}
                          shifts={week.data.shifts}
                          onEmpty={() => openCreateDrawer(d, h)}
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

      {/* Drawer trượt bên phải để thêm khung giờ làm việc */}
      <Drawer.Root open={createOpen} onOpenChange={setCreateOpen} swipeDirection="right">
        <Drawer.Portal>
          <Drawer.Backdrop className="ui-drawer-backdrop fixed inset-0 z-50 bg-ink/40 backdrop-blur-[1px]" />
          <Drawer.Viewport className="ui-drawer-viewport fixed inset-0 z-50 flex justify-end">
            <Drawer.Popup
              aria-label="Thêm khung giờ làm việc"
              className="ui-drawer-panel flex h-full w-full max-w-md flex-col border-l border-line bg-card shadow-float focus:outline-none"
            >
              <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
                <div>
                  <Drawer.Title className="text-lg font-semibold text-foreground">Thêm khung giờ làm việc</Drawer.Title>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Hệ thống tự chia suất theo thời lượng buổi <b className="tabular-nums">{durationMinutes}</b> phút.
                  </p>
                </div>
                <Drawer.Close
                  aria-label="Đóng khung thêm giờ"
                  data-base-ui-swipe-ignore
                  className="relative rounded-lg p-1.5 text-muted-foreground transition-colors before:absolute before:-inset-1.5 hover:bg-surface-low hover:text-foreground"
                >
                  <X aria-hidden className="size-5" />
                </Drawer.Close>
              </div>

              <Drawer.Content className="flex-1 overflow-y-auto px-6 py-5">
                <form
                  id="create-availability-form"
                  noValidate
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const v: CreateAvailabilityPayload = {
                      date: slotDate,
                      from: slotFrom,
                      to: slotTo,
                      location: slotLocation.trim(),
                    }
                    const next: Errors = {}
                    if (!v.date) next.date = "Chọn ngày."
                    if (!v.from) next.from = "Chọn giờ bắt đầu."
                    if (!v.to) next.to = "Chọn giờ kết thúc."
                    if (v.from && v.to && v.to <= v.from) next.to = "Giờ kết thúc phải sau giờ bắt đầu."
                    setErrors(next)
                    if (Object.keys(next).length) return
                    setFormError(null)
                    create.mutate(v)
                  }}
                >
                  <Field id="slot-date" label="Ngày" error={errors.date}>
                    <input
                      {...describedBy("slot-date", errors.date)}
                      name="date"
                      type="date"
                      min={todayISO}
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className={controlClass}
                    />
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field id="slot-from" label="Từ" error={errors.from}>
                      <input
                        {...describedBy("slot-from", errors.from)}
                        name="from"
                        type="time"
                        step={900}
                        value={slotFrom}
                        onChange={(e) => setSlotFrom(e.target.value)}
                        className={controlClass}
                      />
                    </Field>
                    <Field id="slot-to" label="Đến" error={errors.to}>
                      <input
                        {...describedBy("slot-to", errors.to)}
                        name="to"
                        type="time"
                        step={900}
                        value={slotTo}
                        onChange={(e) => setSlotTo(e.target.value)}
                        className={controlClass}
                      />
                    </Field>
                  </div>

                  <Field id="slot-location" label="Địa điểm (tùy chọn)" error={errors.location}>
                    <input
                      {...describedBy("slot-location", errors.location)}
                      name="location"
                      type="text"
                      value={slotLocation}
                      onChange={(e) => setSlotLocation(e.target.value)}
                      placeholder="Ví dụ: Phòng A1.204"
                      className={controlClass}
                    />
                  </Field>

                  {/* Xem trước số suất 50 phút sẽ được tạo */}
                  <div className="rounded-lg border border-line bg-surface-low p-3 text-xs">
                    {preview.count > 0 ? (
                      <p className="text-foreground">
                        Sẽ tạo <b className="font-semibold text-primary tabular-nums">{preview.count} suất</b>:{" "}
                        <span className="text-muted-foreground tabular-nums">{preview.labels.join(", ")}</span>
                      </p>
                    ) : (
                      <p className="text-muted-foreground">
                        Khung giờ cần dài tối thiểu <b className="tabular-nums">{durationMinutes} phút</b> để tách ít nhất 1 suất.
                      </p>
                    )}
                  </div>

                  {overlapsShift && (
                    <Notice tone="info">Khung giờ này trùng với ca trực SOS của bạn — cân nhắc tránh mở suất tư vấn trùng giờ trực.</Notice>
                  )}

                  {formError && <Notice tone="error">{formError}</Notice>}
                </form>
              </Drawer.Content>

              <div data-base-ui-swipe-ignore className="flex items-center justify-end gap-2 border-t border-line bg-surface-low/50 px-6 py-4">
                <button type="button" onClick={() => setCreateOpen(false)} className={buttonClass.quiet}>
                  Hủy
                </button>
                <button
                  type="submit"
                  form="create-availability-form"
                  disabled={create.isPending || preview.count === 0}
                  className={buttonClass.primary}
                >
                  {create.isPending ? "Đang thêm…" : "Thêm khung giờ"}
                </button>
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      <ConfirmDialog
        open={removing !== null}
        title="Xóa suất trống?"
        description={
          removing &&
          `Sinh viên sẽ không đặt được suất ${dayLabel(parseApiDate(removing.startTime))} lúc ${timeFmt.format(parseApiDate(removing.startTime))}.`
        }
        confirmLabel="Xóa suất"
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
    </>
  )
}

const cellBase = "flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left text-xs leading-tight"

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
  const cellEnd = vnCellStartMs(day, hour + 1)
  const cellSlots = slots
    .filter((s) => {
      const t = parseApiTime(s.startTime)
      return t >= cellStart && t < cellEnd
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
  const past = cellEnd <= now
  const onShift = shifts.some((s) => parseApiTime(s.startTime) < cellEnd && cellStart < parseApiTime(s.endTime))
  const shiftRail = onShift ? "border-l-2 border-sos/55" : ""

  if (cellSlots.length > 0) {
    return (
      <div className={cn("flex flex-col gap-1", shiftRail && "pl-0.5")}>
        {cellSlots.map((slot) => {
          const at = vnParts(parseApiDate(slot.startTime)).minute !== 0 ? `${hhmm(slot.startTime)} · ` : ""
          const slotPast = parseApiTime(slot.endTime) <= now
          const loc = slot.location?.trim() || null
          if (slot.booking) {
            const b = slot.booking
            const meta = BOOKING_STYLE[b.status]
            const href =
              b.status === "COMPLETED"
                ? `/appointments/${b.appointmentId}/session`
                : `/appointments?highlight=${b.appointmentId}`
            return (
              <Link
                key={slot.availabilityId}
                href={href}
                aria-label={`${b.studentName}, ${meta.label}, ${dayLabel(day)} ${hhmm(slot.startTime)}${loc ? ` tại ${loc}` : ""}`}
                title={loc ? `${b.studentName} · ${meta.label} · ${loc}` : `${b.studentName} · ${meta.label}`}
                className={cn(cellBase, meta.tone, shiftRail, "transition-colors")}
              >
                <span className="w-full truncate font-semibold" translate="no">
                  {at}
                  {b.studentName}
                </span>
                <span className="w-full truncate text-xs font-normal opacity-90">
                  {meta.label}
                  {loc ? ` · ${loc}` : ""}
                </span>
              </Link>
            )
          }
          return slotPast ? (
            <span
              key={slot.availabilityId}
              title={loc ? `Trống (đã qua) · ${loc}` : undefined}
              className={cn(cellBase, "bg-slate-100 text-slate-600", shiftRail)}
            >
              <span className="w-full truncate">{at}Đã qua</span>
              {loc && <span className="w-full truncate text-xs font-normal">{loc}</span>}
            </span>
          ) : (
            <div
              key={slot.availabilityId}
              title={loc ? `Suất trống · ${loc}` : "Suất trống"}
              className={cn(
                cellBase,
                "group relative border border-primary/25 bg-primary-soft/80 pr-7 font-semibold text-accent-foreground",
                shiftRail,
              )}
            >
              <span className="w-full truncate">{at}Trống</span>
              {loc && <span className="w-full truncate text-xs font-normal">{loc}</span>}
              <button
                type="button"
                onClick={() => onRemove(slot)}
                aria-label={`Xóa suất trống ${dayLabel(day)} ${hhmm(slot.startTime)}${loc ? ` tại ${loc}` : ""}`}
                className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-accent-foreground transition-colors before:absolute before:-inset-2 hover:bg-card/80 hover:text-sos-ink focus-visible:bg-card focus-visible:text-sos-ink"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    )
  }

  if (past) return <span aria-hidden className={cn(cellBase, "bg-surface-low/50", shiftRail)} />
  return (
    <button
      type="button"
      onClick={onEmpty}
      aria-label={`Mở khung giờ ${dayLabel(day)} ${pad2(hour)}:00`}
      className={cn(
        cellBase,
        "border border-line/50 bg-transparent text-transparent transition-colors hover:border-primary/60 hover:bg-primary-soft/30 hover:text-primary focus-visible:border-primary focus-visible:text-primary [@media(hover:none)]:text-muted-foreground/60",
        shiftRail,
      )}
    >
      + Mở suất
    </button>
  )
}
