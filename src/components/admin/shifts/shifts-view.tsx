"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import {
  ADMIN_SHIFT_COUNSELORS_QUERY_KEY,
  ADMIN_SHIFTS_QUERY_KEY,
  adminShiftsApi,
} from "@/lib/api/admin-shifts"
import { ADMIN_CONFIG_QUERY_KEY, adminConfigApi } from "@/lib/api/admin-config"
import { useAdminReady } from "../admin-providers"
import type { ApiError, DutyShiftView, ServiceHour } from "@/types"
import { Chip } from "../../workspace/panel"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, selectClass, useSearchParamState } from "@/components/common/ui"

// ----------------------------- Ngày giờ địa phương --------------------

const pad2 = (n: number) => String(n).padStart(2, "0")
const toISODate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const fromISODate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** Thứ Hai của tuần chứa ngày d. */
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))
/** JS getDay (0 = CN) -> dayOfWeek của Service_Hours (1 = T2 … 7 = CN). */
const dayOfWeek = (d: Date) => (((d.getDay() + 6) % 7) + 1) as ServiceHour["dayOfWeek"]
const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

const dayFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })
const rangeFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })

type Errors = Partial<Record<"shiftDate" | "startTime" | "endTime" | "primaryCounselorId" | "backupCounselorId", string>>

export function ShiftsView() {
  const ready = useAdminReady()
  const { params, set } = useSearchParamState()
  const weekParam = params.get("week")
  const monday = mondayOf(weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? fromISODate(weekParam) : new Date())
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const from = toISODate(days[0])
  const to = toISODate(days[6])
  const todayISO = toISODate(new Date())

  const qc = useQueryClient()
  const shifts = useQuery({
    enabled: ready,
    queryKey: [...ADMIN_SHIFTS_QUERY_KEY, from],
    queryFn: () => adminShiftsApi.listShifts(from, to),
    placeholderData: (prev) => prev,
  })
  const config = useQuery({ enabled: ready, queryKey: ADMIN_CONFIG_QUERY_KEY, queryFn: () => adminConfigApi.getConfig() })
  const counselors = useQuery({
    enabled: ready,
    queryKey: ADMIN_SHIFT_COUNSELORS_QUERY_KEY,
    queryFn: () => adminShiftsApi.listCounselors(),
  })

  const [editing, setEditing] = useState<DutyShiftView | null>(null)
  const [removing, setRemoving] = useState<DutyShiftView | null>(null)
  const [draftDate, setDraftDate] = useState<string | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const byDay = useMemo(() => {
    const map = new Map<string, DutyShiftView[]>()
    for (const s of shifts.data ?? []) map.set(s.shiftDate, [...(map.get(s.shiftDate) ?? []), s])
    return map
  }, [shifts.data])

  const openDays = new Map((config.data?.serviceHours ?? []).map((h) => [h.dayOfWeek, h]))
  const uncovered = config.data ? days.filter((d) => openDays.has(dayOfWeek(d)) && !byDay.get(toISODate(d))?.length && toISODate(d) >= todayISO) : []
  const inactiveShifts = useMemo(
    () => (shifts.data ?? []).filter((s) => s.primaryInactive || s.backupInactive),
    [shifts.data],
  )

  const save = useMutation({
    mutationFn: adminShiftsApi.upsertShift,
    onSuccess: (shift) => {
      setMessage({
        tone: "success",
        text: `Đã lưu ca ${rangeFmt.format(fromISODate(shift.shiftDate))}: ${shift.primary.fullName} trực chính, ${shift.backup.fullName} dự phòng.`,
      })
      setEditing(null)
      setDraftDate(null)
      setErrors({})
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
    },
    onError: (err: ApiError) => {
      const next: Errors = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k as keyof Errors] = v[0]
      setErrors(next)
      setMessage({ tone: "error", text: err.message })
      focusFirst(next)
    },
  })

  const remove = useMutation<void, ApiError, DutyShiftView>({
    mutationFn: (shift) => adminShiftsApi.deleteShift(shift.shiftId),
    onSuccess: (_, shift) => {
      setMessage({
        tone: "success",
        text: `Đã xóa ca trực ${rangeFmt.format(fromISODate(shift.shiftDate))} (${hhmm(shift.startTime)}–${hhmm(shift.endTime)}).`,
      })
      if (editing?.shiftId === shift.shiftId) setEditing(null)
      setRemoving(null)
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
    },
    onError: (err) => {
      setMessage({ tone: "error", text: err.message })
      setRemoving(null)
    },
  })

  function focusFirst(errs: Errors) {
    const first = (["shiftDate", "startTime", "endTime", "primaryCounselorId", "backupCounselorId"] as const).find((k) => errs[k])
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
  }

  function startEdit(shift: DutyShiftView | null, date?: string) {
    setEditing(shift)
    setDraftDate(date ?? null)
    setErrors({})
    setMessage(null)
    // Đưa form vào tầm nhìn trên màn hình hẹp, rồi focus ô đầu tiên.
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
      formRef.current?.querySelector<HTMLElement>('[name="shiftDate"]')?.focus({ preventScroll: true })
    })
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const req = {
      shiftId: editing?.shiftId,
      shiftDate: String(data.get("shiftDate") ?? ""),
      startTime: String(data.get("startTime") ?? ""),
      endTime: String(data.get("endTime") ?? ""),
      primaryCounselorId: Number(data.get("primaryCounselorId")),
      backupCounselorId: Number(data.get("backupCounselorId")),
    }
    const next: Errors = {}
    if (!req.shiftDate) next.shiftDate = "Chọn ngày trực."
    else if (openDays.size > 0 && !openDays.has(dayOfWeek(fromISODate(req.shiftDate))))
      next.shiftDate = "Ngày này không nằm trong giờ phục vụ đã cấu hình."
    if (!req.startTime) next.startTime = "Nhập giờ bắt đầu."
    if (!req.endTime) next.endTime = "Nhập giờ kết thúc."
    else if (req.startTime && req.endTime <= req.startTime) next.endTime = "Giờ kết thúc phải sau giờ bắt đầu."
    if (!req.primaryCounselorId) next.primaryCounselorId = "Chọn chuyên viên trực chính."
    if (!req.backupCounselorId) next.backupCounselorId = "Chọn chuyên viên dự phòng."
    else if (req.backupCounselorId === req.primaryCounselorId) next.backupCounselorId = "Dự phòng phải khác chuyên viên trực chính."
    setErrors(next)
    setMessage(null)
    if (Object.keys(next).length) return focusFirst(next)
    save.mutate(req)
  }

  // Giá trị mặc định cho form: ca đang sửa, hoặc ngày được chọn + giờ phục vụ của ngày đó.
  const defaultDate = editing?.shiftDate ?? draftDate ?? (uncovered[0] ? toISODate(uncovered[0]) : todayISO)
  const defaultHours = openDays.get(dayOfWeek(fromISODate(defaultDate)))
  const defaults = {
    shiftDate: defaultDate,
    startTime: editing ? hhmm(editing.startTime) : (defaultHours?.openTime.slice(0, 5) ?? "07:30"),
    endTime: editing ? hhmm(editing.endTime) : (defaultHours?.closeTime.slice(0, 5) ?? "17:30"),
    primary: editing?.primaryCounselorId ?? "",
    backup: editing?.backupCounselorId ?? "",
  }

  return (
    <>
      <PageHeader
        title="Lịch trực"
        actions={
          <>
            <button type="button" onClick={() => set({ week: toISODate(addDays(monday, -7)) })} className={buttonClass.quiet}>
              <ChevronLeft aria-hidden className="size-4" />
              Tuần trước
            </button>
            <button type="button" onClick={() => set({ week: null })} disabled={!weekParam} className={buttonClass.quiet}>
              Tuần này
            </button>
            <button type="button" onClick={() => set({ week: toISODate(addDays(monday, 7)) })} className={buttonClass.quiet}>
              Tuần sau
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold" aria-live="polite">
              Tuần <span className="tabular-nums">{rangeFmt.format(days[0])}</span> đến <span className="tabular-nums">{rangeFmt.format(days[6])}</span>
            </h2>
            {uncovered.length > 0 && (
              <Chip className="bg-sos-soft text-sos-ink">
                <TriangleAlert aria-hidden className="size-3.5" />
                {uncovered.length} ngày phục vụ chưa có ca
              </Chip>
            )}
          </div>

          {inactiveShifts.length > 0 && (
            <div className="mb-3">
              <Notice tone="error">
                Có {inactiveShifts.length} ca trực có chuyên viên đã bị khóa hoặc xóa — vui lòng sửa ca để đổi người trực.
              </Notice>
            </div>
          )}

          {shifts.isPending || config.isPending ? (
            <div role="status" aria-label="Đang tải lịch trực…" className="h-96 rounded-lg bg-surface-low" />
          ) : shifts.isError ? (
            <Notice tone="error">Không tải được lịch trực. Tải lại trang để thử lại.</Notice>
          ) : (
            <div className="relative overflow-x-auto overscroll-x-contain rounded-lg border border-line">
              <table className="w-full border-collapse text-left text-[13px] leading-5">
                <thead>
                  <tr className="border-b border-line bg-surface-low text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="w-28 px-4 py-2.5">Ngày</th>
                    <th scope="col" className="px-4 py-2.5">Ca trực</th>
                  </tr>
                </thead>
                <tbody className={cn("divide-y divide-line", shifts.isFetching && "opacity-70")}>
                  {days.map((d) => {
                    const iso = toISODate(d)
                    const list = byDay.get(iso) ?? []
                    const hours = openDays.get(dayOfWeek(d))
                    const past = iso < todayISO
                    return (
                      <tr key={iso} className={cn(iso === todayISO && "bg-primary-soft/40")}>
                        <th scope="row" className="px-4 py-3 align-top font-semibold whitespace-nowrap first-letter:uppercase">
                          {dayFmt.format(d)}
                          {iso === todayISO && <span className="block text-[11px] font-medium text-primary">Hôm nay</span>}
                        </th>
                        <td className="px-4 py-3 align-top">
                          {list.length > 0 ? (
                            <ul className="space-y-2">
                              {list.map((s) => (
                                <li key={s.shiftId} className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold tabular-nums">
                                      {timeFmt.format(new Date(s.startTime))} đến {timeFmt.format(new Date(s.endTime))}
                                      {(s.primaryInactive || s.backupInactive) && (
                                        <Chip className="ml-2 bg-sos-soft text-sos-ink">Cần đổi người trực</Chip>
                                      )}
                                    </p>
                                    <p className={cn(s.primaryInactive && "text-sos-ink font-medium")}>
                                      <span className="text-muted-foreground">Chính:</span> {s.primary.fullName}
                                      {s.primaryInactive && " (đã khóa/xóa)"}
                                    </p>
                                    <p className={cn(s.backupInactive && "text-sos-ink font-medium")}>
                                      <span className="text-muted-foreground">Dự phòng:</span> {s.backup.fullName}
                                      {s.backupInactive && " (đã khóa/xóa)"}
                                    </p>
                                  </div>
                                  {!past && (
                                    <div className="flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => startEdit(s)}
                                        aria-label={`Sửa ca ${dayFmt.format(d)} ${timeFmt.format(new Date(s.startTime))}`}
                                        className={cn(buttonClass.rowQuiet, editing?.shiftId === s.shiftId && "border-primary text-primary")}
                                      >
                                        <Pencil aria-hidden className="mr-1.5 size-3.5" />
                                        Sửa
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setRemoving(s)}
                                        aria-label={`Xóa ca ${dayFmt.format(d)} ${timeFmt.format(new Date(s.startTime))}`}
                                        className={cn(buttonClass.rowQuiet, "text-sos-ink hover:border-sos/40 hover:bg-sos-soft/50")}
                                      >
                                        <Trash2 aria-hidden className="mr-1.5 size-3.5" />
                                        Xóa
                                      </button>
                                    </div>
                                  )}
                                </li>
                              ))}
                              {!past && (
                                <li>
                                  <button type="button" onClick={() => startEdit(null, iso)} className={buttonClass.rowQuiet}>
                                    <Plus aria-hidden className="mr-1.5 size-3.5" />
                                    Thêm ca trong ngày
                                  </button>
                                </li>
                              )}
                            </ul>
                          ) : hours && !past ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium text-sos-ink">
                                Chưa có ca trực trong giờ phục vụ{" "}
                                <span className="tabular-nums">
                                  ({hours.openTime.slice(0, 5)} đến {hours.closeTime.slice(0, 5)})
                                </span>
                              </p>
                              <button type="button" onClick={() => startEdit(null, iso)} className={buttonClass.rowPrimary}>
                                Thêm ca
                              </button>
                            </div>
                          ) : (
                            <p className="text-muted-foreground">{hours ? "Không có ca" : "Không phục vụ"}</p>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title={editing ? "Sửa ca trực" : "Thêm ca trực"} titleId="shift-form-title" className="xl:sticky xl:top-24">
          <form
            ref={formRef}
            key={`${editing?.shiftId ?? "new"}-${defaultDate}`}
            noValidate
            onSubmit={onSubmit}
            aria-labelledby="shift-form-title"
            className="space-y-4"
          >
            <div aria-live="polite">{message && <Notice tone={message.tone}>{message.text}</Notice>}</div>

            <Field id="shift-date" label="Ngày trực" error={errors.shiftDate}>
              <input {...describedBy("shift-date", errors.shiftDate)} name="shiftDate" type="date" min={todayISO} defaultValue={defaults.shiftDate} className={controlClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="shift-start" label="Bắt đầu" error={errors.startTime}>
                <input {...describedBy("shift-start", errors.startTime)} name="startTime" type="time" step={300} defaultValue={defaults.startTime} className={controlClass} />
              </Field>
              <Field id="shift-end" label="Kết thúc" error={errors.endTime}>
                <input {...describedBy("shift-end", errors.endTime)} name="endTime" type="time" step={300} defaultValue={defaults.endTime} className={controlClass} />
              </Field>
            </div>
            <Field id="shift-primary" label="Chuyên viên trực chính" error={errors.primaryCounselorId}>
              <select {...describedBy("shift-primary", errors.primaryCounselorId)} name="primaryCounselorId" defaultValue={defaults.primary} className={selectClass}>
                <option value="">Chọn chuyên viên</option>
                {counselors.data?.map((c) => (
                  <option key={c.counselorId} value={c.counselorId}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="shift-backup"
              label="Chuyên viên dự phòng"
              error={errors.backupCounselorId}
              hint="Mỗi ca bắt buộc có 1 trực chính và 1 dự phòng khác nhau."
            >
              <select {...describedBy("shift-backup", errors.backupCounselorId, "hint")} name="backupCounselorId" defaultValue={defaults.backup} className={selectClass}>
                <option value="">Chọn chuyên viên</option>
                {counselors.data?.map((c) => (
                  <option key={c.counselorId} value={c.counselorId}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </Field>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={save.isPending} className={cn(buttonClass.primary, "flex-1")}>
                {save.isPending ? "Đang lưu…" : "Lưu ca trực"}
              </button>
              {(editing || draftDate) && (
                <button type="button" onClick={() => startEdit(null)} className={buttonClass.quiet}>
                  Hủy sửa
                </button>
              )}
            </div>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title="Xóa ca trực SOS?"
        description={
          removing &&
          `Ca ngày ${rangeFmt.format(fromISODate(removing.shiftDate))} (${hhmm(removing.startTime)}–${hhmm(removing.endTime)}) sẽ bị xóa khỏi lịch trực.`
        }
        confirmLabel="Xóa ca"
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />
    </>
  )
}
