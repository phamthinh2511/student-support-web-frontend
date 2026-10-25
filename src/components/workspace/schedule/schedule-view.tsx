"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Info } from "lucide-react"
import { useRef, useState } from "react"
import { addDays, dayLabel, fromISODate, hhmm, localISO, mondayOf, timeFmt, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { mockCounselorApi, mockRuntimeConfig, type MyDutyShiftView, type WeekSlotView } from "@/mocks"
import type { ApiError } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

/** Hàng giờ hiển thị trên lưới: 07:00 … 17:00. */
const HOURS = Array.from({ length: 11 }, (_, i) => 7 + i)

const LEGEND = [
  { label: "Suất trống", tone: "bg-primary-soft" },
  { label: "Đã đặt", tone: "bg-primary" },
  { label: "Chờ xác nhận", tone: "bg-amber-100" },
  { label: "Ca trực SOS", tone: "bg-sos-soft" },
]

type Errors = Partial<Record<"date" | "from" | "to", string>>

export function ScheduleView() {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const { params, set } = useSearchParamState()
  const weekParam = params.get("week")
  const monday = mondayOf(weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? fromISODate(weekParam) : new Date())
  // Chỉ hiện ngày có giờ phục vụ (Service_Hours: 1 = T2 … 7 = CN).
  const openDays = new Set<number>(mockRuntimeConfig.serviceHours.map((h) => h.dayOfWeek))
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((_, i) => openDays.has(i + 1))
  const from = toISODate(addDays(monday, 0))
  const to = toISODate(addDays(monday, 6))

  const week = useQuery({
    enabled: ready,
    queryKey: ["schedule", from],
    queryFn: () => mockCounselorApi.listWeek(from, to),
    placeholderData: (prev) => prev,
  })

  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [removing, setRemoving] = useState<WeekSlotView | null>(null)
  // Mốc "đã qua" của lưới; không cần chính xác từng giây.
  const [now] = useState(() => Date.now())
  const formRef = useRef<HTMLFormElement>(null)

  const create = useMutation<{ created: number }, ApiError, { date: string; from: string; to: string }>({
    mutationFn: (v) => mockCounselorApi.createAvailability({ startTime: localISO(v.date, v.from), endTime: localISO(v.date, v.to) }),
    onSuccess: ({ created }, v) => {
      setErrors({})
      setMessage({ tone: "success", text: `Đã mở ${created} suất ngày ${dayLabel(fromISODate(v.date))}.` })
      void qc.invalidateQueries({ queryKey: ["schedule"] })
      const target = toISODate(mondayOf(fromISODate(v.date)))
      if (target !== from) set({ week: target })
    },
    onError: (err) => {
      const next: Errors = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k as keyof Errors] = v[0]
      setErrors(next)
      setMessage({ tone: "error", text: err.message })
    },
  })

  const remove = useMutation<unknown, ApiError, WeekSlotView>({
    mutationFn: (slot) => mockCounselorApi.deleteAvailability(slot.availabilityId),
    onSuccess: (_, slot) => {
      setMessage({ tone: "success", text: `Đã xóa suất ${dayLabel(new Date(slot.startTime))} lúc ${timeFmt.format(new Date(slot.startTime))}.` })
      setRemoving(null)
      void qc.invalidateQueries({ queryKey: ["schedule"] })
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

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <Card className="space-y-4 xl:col-span-8">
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

          {!week.data ? (
            <SkeletonRows rows={6} className="h-9" />
          ) : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th scope="col" className="w-14">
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
                  {HOURS.map((h) => (
                    <tr key={h}>
                      <th scope="row" className="text-left text-[11px] font-medium text-muted-foreground tabular-nums">
                        {String(h).padStart(2, "0")}:00
                      </th>
                      {days.map((d) => (
                        <td key={d.toISOString()} className="p-0">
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

        <Card title="Thêm khung giờ làm việc" className="xl:col-span-4">
          <form
            ref={formRef}
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const v = { date: String(data.get("date") ?? ""), from: String(data.get("from") ?? ""), to: String(data.get("to") ?? "") }
              const next: Errors = {}
              if (!v.date) next.date = "Chọn ngày."
              if (!v.from) next.from = "Chọn giờ bắt đầu."
              if (!v.to) next.to = "Chọn giờ kết thúc."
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
            <p className="text-xs text-muted-foreground">
              Khung giờ được chia thành suất theo thời lượng buổi{" "}
              <b className="tabular-nums">{mockRuntimeConfig.config.sessionDurationMinutes}</b> phút do đơn vị cấu hình.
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
        description={removing && `Sinh viên sẽ không đặt được suất ${dayLabel(new Date(removing.startTime))} lúc ${timeFmt.format(new Date(removing.startTime))}.`}
        confirmLabel="Xóa suất"
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
    </>
  )
}

const cellBase = "flex h-9 w-full items-center truncate rounded-md px-2 text-left text-[11px] leading-tight font-medium"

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
  const cellStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).getTime()
  const cellEnd = cellStart + 3600_000
  const slot = slots.find((s) => {
    const t = Date.parse(s.startTime)
    return t >= cellStart && t < cellEnd
  })
  const past = cellEnd <= now
  const at = slot && new Date(slot.startTime).getMinutes() !== 0 ? `${hhmm(slot.startTime)} · ` : ""

  if (slot?.booking) {
    const b = slot.booking
    const tone =
      b.status === "CONFIRMED"
        ? "bg-primary text-primary-foreground hover:bg-primary-hover"
        : b.status === "PENDING"
          ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
          : "bg-secondary-soft text-secondary-ink hover:bg-secondary-soft/70"
    const label = b.status === "CONFIRMED" ? "Đã xác nhận" : b.status === "PENDING" ? "Chờ xác nhận" : "Đề nghị đổi lịch"
    return (
      <Link href="/appointments" title={`${b.studentName} · ${label}`} className={cn(cellBase, tone, "transition-colors")}>
        {at}
        <span translate="no">{b.studentName}</span>&nbsp;· {label}
      </Link>
    )
  }
  if (slot) {
    return past ? (
      <span className={cn(cellBase, "bg-primary-soft/50 text-muted-foreground")}>{at}Trống (đã qua)</span>
    ) : (
      <button
        type="button"
        onClick={() => onRemove(slot)}
        aria-label={`Suất trống ${dayLabel(day)} ${hhmm(slot.startTime)}, bấm để xóa`}
        className={cn(cellBase, "bg-primary-soft font-semibold text-accent-foreground transition-colors hover:ring-1 hover:ring-primary")}
      >
        {at}Trống
      </button>
    )
  }

  const shift = shifts.find((s) => Date.parse(s.startTime) < cellEnd && cellStart < Date.parse(s.endTime))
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
