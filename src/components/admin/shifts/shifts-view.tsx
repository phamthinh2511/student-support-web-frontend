"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Copy, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { addDays, dateFmt as rangeFmt, fromISODate, hhmm, mondayOf, parseApiDate, timeFmt, toISODate, VN_TIME_ZONE, vnParts } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import {
  ADMIN_SHIFT_COUNSELORS_QUERY_KEY,
  ADMIN_SHIFTS_QUERY_KEY,
  adminShiftsApi,
} from "@/lib/api/admin-shifts"
import { ADMIN_CONFIG_QUERY_KEY, adminConfigApi } from "@/lib/api/admin-config"
import { useAdminReady } from "../admin-providers"
import type { ApiError, DutyShiftView, ServiceHour, UpsertShiftRequest } from "@/types"
import { Chip } from "../../workspace/panel"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, PendingLabel, selectClass, useSearchParamState } from "@/components/common/ui"

// ----------------------------- Ngày giờ Việt Nam (GMT+7) --------------

/** Ngày trong tuần theo giờ VN -> dayOfWeek của Service_Hours (1 = T2 … 7 = CN). */
const dayOfWeek = (d: Date) => (((vnParts(d).weekday + 6) % 7) + 1) as ServiceHour["dayOfWeek"]

const dayFmt = new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: VN_TIME_ZONE })

function toMinutes(time: string): number {
  const [h = 0, m = 0] = time.slice(0, 5).split(":").map(Number)
  return h * 60 + m
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

/** Tính các khoảng giờ phục vụ chưa được ca trực nào bao phủ. */
function findUncoveredIntervals(openTime: string, closeTime: string, dayShifts: DutyShiftView[]): Array<[string, string]> {
  const openMin = toMinutes(openTime)
  const closeMin = toMinutes(closeTime)
  if (closeMin <= openMin) return []

  const intervals = dayShifts
    .map((s) => [Math.max(openMin, toMinutes(hhmm(s.startTime))), Math.min(closeMin, toMinutes(hhmm(s.endTime)))] as const)
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0])

  const gaps: Array<[string, string]> = []
  let cursor = openMin
  for (const [start, end] of intervals) {
    if (start > cursor) gaps.push([fromMinutes(cursor), fromMinutes(start)])
    if (end > cursor) cursor = end
  }
  if (cursor < closeMin) gaps.push([fromMinutes(cursor), fromMinutes(closeMin)])
  return gaps
}

type Errors = Partial<Record<"shiftDate" | "startTime" | "endTime" | "primaryCounselorId" | "backupCounselorId", string>>

export function ShiftsView() {
  const ready = useAdminReady()
  const { params, set } = useSearchParamState()
  const weekParam = params.get("week")
  const [todayISO, setTodayISO] = useState("")
  useEffect(() => {
    setTodayISO(toISODate(new Date()))
  }, [])
  const monday = useMemo(() => {
    if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) return mondayOf(fromISODate(weekParam))
    return todayISO ? mondayOf(fromISODate(todayISO)) : null
  }, [todayISO, weekParam])
  const days = useMemo(() => (monday ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : []), [monday])
  const from = days[0] ? toISODate(days[0]) : ""
  const to = days[6] ? toISODate(days[6]) : ""
  const prevFrom = days[0] ? toISODate(addDays(days[0], -7)) : ""
  const prevTo = days[6] ? toISODate(addDays(days[6], -7)) : ""
  const isCurrentOrFutureWeek = Boolean(todayISO && to && to >= todayISO)

  const qc = useQueryClient()
  const shifts = useQuery({
    enabled: ready && Boolean(from),
    queryKey: [...ADMIN_SHIFTS_QUERY_KEY, from],
    queryFn: () => adminShiftsApi.listShifts(from, to),
    placeholderData: (prev) => prev,
  })
  const prevWeekShifts = useQuery({
    enabled: ready && Boolean(prevFrom) && isCurrentOrFutureWeek,
    queryKey: [...ADMIN_SHIFTS_QUERY_KEY, prevFrom],
    queryFn: () => adminShiftsApi.listShifts(prevFrom, prevTo),
  })
  const config = useQuery({ enabled: ready, queryKey: ADMIN_CONFIG_QUERY_KEY, queryFn: () => adminConfigApi.getConfig() })
  const counselors = useQuery({
    enabled: ready,
    queryKey: ADMIN_SHIFT_COUNSELORS_QUERY_KEY,
    queryFn: () => adminShiftsApi.listCounselors(),
  })

  const [editing, setEditing] = useState<DutyShiftView | null>(null)
  const [removing, setRemoving] = useState<DutyShiftView | null>(null)
  const [confirmCopy, setConfirmCopy] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [pageNotice, setPageNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const initializedRef = useRef(false)

  // State controlled cho biểu mẫu thêm/sửa ca trực.
  const [shiftDate, setShiftDate] = useState("")
  const [startTime, setStartTime] = useState("07:30")
  const [endTime, setEndTime] = useState("17:30")
  const [primaryCounselorId, setPrimaryCounselorId] = useState("")
  const [backupCounselorId, setBackupCounselorId] = useState("")

  const byDay = useMemo(() => {
    const map = new Map<string, DutyShiftView[]>()
    for (const s of shifts.data ?? []) map.set(s.shiftDate, [...(map.get(s.shiftDate) ?? []), s])
    return map
  }, [shifts.data])

  const openDays = useMemo(
    () => new Map((config.data?.serviceHours ?? []).map((h) => [h.dayOfWeek, h])),
    [config.data?.serviceHours],
  )

  const gapSummary = useMemo(() => {
    if (!config.data) return []
    return days
      .map((d) => {
        const iso = toISODate(d)
        const hours = openDays.get(dayOfWeek(d))
        if (!hours || iso < todayISO) return null
        const gaps = findUncoveredIntervals(hours.openTime, hours.closeTime, byDay.get(iso) ?? [])
        return gaps.length > 0 ? { iso, date: d, gaps } : null
      })
      .filter((x): x is { iso: string; date: Date; gaps: Array<[string, string]> } => x !== null)
  }, [byDay, config.data, days, openDays, todayISO])

  const uncovered = useMemo(
    () => (config.data ? days.filter((d) => openDays.has(dayOfWeek(d)) && !byDay.get(toISODate(d))?.length && toISODate(d) >= todayISO) : []),
    [byDay, config.data, days, openDays, todayISO],
  )

  const inactiveShifts = useMemo(
    () => (shifts.data ?? []).filter((s) => s.primaryInactive || s.backupInactive),
    [shifts.data],
  )

  // Khởi tạo ngày & giờ mặc định một lần khi cấu hình và lịch tải xong.
  useEffect(() => {
    if (initializedRef.current || !config.data || !shifts.data) return
    initializedRef.current = true
    const firstDate = uncovered[0] ? toISODate(uncovered[0]) : todayISO
    const hrs = openDays.get(dayOfWeek(fromISODate(firstDate)))
    setShiftDate(firstDate)
    setStartTime(hrs?.openTime.slice(0, 5) ?? "07:30")
    setEndTime(hrs?.closeTime.slice(0, 5) ?? "17:30")
  }, [config.data, openDays, shifts.data, todayISO, uncovered])

  // Danh sách ca có thể sao chép từ tuần trước.
  const copyCandidates = useMemo<UpsertShiftRequest[]>(() => {
    if (!isCurrentOrFutureWeek || !prevWeekShifts.data?.length) return []
    const activeIds = new Set((counselors.data ?? []).map((c) => c.counselorId))
    const list: UpsertShiftRequest[] = []
    for (const s of prevWeekShifts.data) {
      const targetDate = toISODate(addDays(fromISODate(s.shiftDate), 7))
      if (targetDate < todayISO) continue
      if (openDays.size > 0 && !openDays.has(dayOfWeek(fromISODate(targetDate)))) continue
      if ((byDay.get(targetDate) ?? []).length > 0) continue
      if (s.primaryInactive || s.backupInactive) continue
      if (activeIds.size > 0 && (!activeIds.has(s.primaryCounselorId) || !activeIds.has(s.backupCounselorId))) continue
      if (s.primaryCounselorId === s.backupCounselorId) continue
      list.push({
        shiftDate: targetDate,
        startTime: hhmm(s.startTime),
        endTime: hhmm(s.endTime),
        primaryCounselorId: s.primaryCounselorId,
        backupCounselorId: s.backupCounselorId,
      })
    }
    return list
  }, [byDay, counselors.data, isCurrentOrFutureWeek, openDays, prevWeekShifts.data, todayISO])

  const save = useMutation({
    mutationFn: adminShiftsApi.upsertShift,
    onSuccess: (shift) => {
      const msg = `Đã lưu ca ${rangeFmt.format(fromISODate(shift.shiftDate))}: ${shift.primary.fullName} trực chính, ${shift.backup.fullName} dự phòng.`
      toast.success(msg)
      setPageNotice(null)
      setFormError(null)
      setEditing(null)
      setErrors({})
      setPrimaryCounselorId("")
      setBackupCounselorId("")
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
    },
    onError: (err: ApiError) => {
      const next: Errors = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k as keyof Errors] = v[0]
      setErrors(next)
      setFormError(err.message)
      focusFirst(next)
    },
  })

  const remove = useMutation<void, ApiError, DutyShiftView>({
    mutationFn: (shift) => adminShiftsApi.deleteShift(shift.shiftId),
    onSuccess: (_, shift) => {
      toast.success(`Đã xóa ca trực ${rangeFmt.format(fromISODate(shift.shiftDate))} (${hhmm(shift.startTime)}–${hhmm(shift.endTime)}).`)
      setPageNotice(null)
      if (editing?.shiftId === shift.shiftId) resetForm()
      setRemoving(null)
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
    },
    onError: (err) => {
      toast.error(err.message || "Không thể xóa ca trực.")
      setPageNotice({ tone: "error", text: err.message || "Không thể xóa ca trực." })
      setRemoving(null)
    },
  })

  const copyLastWeek = useMutation({
    mutationFn: async (items: UpsertShiftRequest[]) => {
      for (const item of items) {
        await adminShiftsApi.upsertShift(item)
      }
      return items.length
    },
    onSuccess: (count) => {
      setConfirmCopy(false)
      toast.success(`Đã sao chép ${count} ca trực từ tuần trước.`)
      setPageNotice({ tone: "success", text: `Đã sao chép ${count} ca trực từ tuần trước.` })
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
    },
    onError: (err: ApiError) => {
      setConfirmCopy(false)
      toast.error(err.message || "Không sao chép được đầy đủ ca trực từ tuần trước.")
      setPageNotice({ tone: "error", text: err.message || "Không sao chép được đầy đủ ca trực từ tuần trước." })
      void qc.invalidateQueries({ queryKey: ADMIN_SHIFTS_QUERY_KEY })
    },
  })

  function focusFirst(errs: Errors) {
    const first = (["shiftDate", "startTime", "endTime", "primaryCounselorId", "backupCounselorId"] as const).find((k) => errs[k])
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
  }

  function resetForm(targetDate?: string) {
    const d = targetDate ?? (uncovered[0] ? toISODate(uncovered[0]) : todayISO)
    const hrs = openDays.get(dayOfWeek(fromISODate(d)))
    setEditing(null)
    setShiftDate(d)
    setStartTime(hrs?.openTime.slice(0, 5) ?? "07:30")
    setEndTime(hrs?.closeTime.slice(0, 5) ?? "17:30")
    setPrimaryCounselorId("")
    setBackupCounselorId("")
    setErrors({})
    setFormError(null)
  }

  function startEdit(shift: DutyShiftView | null, date?: string) {
    if (shift) {
      setEditing(shift)
      setShiftDate(shift.shiftDate)
      setStartTime(hhmm(shift.startTime))
      setEndTime(hhmm(shift.endTime))
      setPrimaryCounselorId(String(shift.primaryCounselorId))
      setBackupCounselorId(String(shift.backupCounselorId))
      setErrors({})
      setFormError(null)
    } else {
      resetForm(date)
    }
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
      formRef.current?.querySelector<HTMLElement>('[name="shiftDate"]')?.focus({ preventScroll: true })
    })
  }

  function handleDateChange(nextDate: string) {
    setShiftDate(nextDate)
    setErrors((prev) => ({ ...prev, shiftDate: undefined }))
    if (!editing && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const hrs = openDays.get(dayOfWeek(fromISODate(nextDate)))
      if (hrs) {
        setStartTime(hrs.openTime.slice(0, 5))
        setEndTime(hrs.closeTime.slice(0, 5))
      }
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const req: UpsertShiftRequest = {
      shiftId: editing?.shiftId,
      shiftDate,
      startTime,
      endTime,
      primaryCounselorId: Number(primaryCounselorId),
      backupCounselorId: Number(backupCounselorId),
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
    setFormError(null)
    setPageNotice(null)
    if (Object.keys(next).length) return focusFirst(next)
    save.mutate(req)
  }

  const selectedDateHours = /^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ? openDays.get(dayOfWeek(fromISODate(shiftDate))) : undefined
  const activeCounselorCount = counselors.data?.length ?? 0
  const notEnoughCounselors = !counselors.isPending && !counselors.isError && activeCounselorCount < 2

  return (
    <>
      <PageHeader
        title="Lịch trực"
        actions={
          <>
            {isCurrentOrFutureWeek && (
              <button
                type="button"
                onClick={() => setConfirmCopy(true)}
                disabled={copyCandidates.length === 0 || copyLastWeek.isPending}
                title={
                  copyCandidates.length === 0
                    ? "Không có ca trực hợp lệ nào từ tuần trước để sao chép sang ngày trống"
                    : `Sao chép ${copyCandidates.length} ca từ tuần trước`
                }
                className={buttonClass.secondary}
              >
                <Copy aria-hidden className="size-4" />
                Sao chép tuần trước
              </button>
            )}
            <button type="button" onClick={() => monday && set({ week: toISODate(addDays(monday, -7)) })} disabled={!monday} className={buttonClass.quiet}>
              <ChevronLeft aria-hidden className="size-4" />
              Tuần trước
            </button>
            <button type="button" onClick={() => set({ week: null })} disabled={!weekParam} className={cn(buttonClass.quiet, "disabled:bg-card/80 disabled:opacity-90")}>
              Tuần này
            </button>
            <button type="button" onClick={() => monday && set({ week: toISODate(addDays(monday, 7)) })} disabled={!monday} className={buttonClass.quiet}>
              Tuần sau
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </>
        }
      />

      <div aria-live="polite" className="mb-4 space-y-2 empty:mb-0">
        {pageNotice && <Notice tone={pageNotice.tone}>{pageNotice.text}</Notice>}
        {config.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sos/35 bg-sos-soft/95 px-3.5 py-2.5 text-sm text-sos-ink shadow-card">
            <span>Không tải được giờ phục vụ đã cấu hình — hệ thống tạm thời không kiểm tra được khung giờ thiếu trực.</span>
            <button type="button" onClick={() => void config.refetch()} className={buttonClass.rowQuiet}>
              Thử lại
            </button>
          </div>
        )}
        {counselors.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sos/35 bg-sos-soft/95 px-3.5 py-2.5 text-sm text-sos-ink shadow-card">
            <span>Không tải được danh sách chuyên viên trực.</span>
            <button type="button" onClick={() => void counselors.refetch()} className={buttonClass.rowQuiet}>
              Thử lại
            </button>
          </div>
        )}
        {notEnoughCounselors && (
          <Notice tone="info">
            Hiện chỉ có {activeCounselorCount} chuyên viên đang hoạt động. Cần tối thiểu 2 chuyên viên để phân công 1 trực chính và 1 dự phòng khác nhau.
          </Notice>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="relative overflow-hidden">
          {shifts.isFetching && !shifts.isPending && (
            <div aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-primary/25">
              <div className="h-full w-1/3 bg-primary motion-safe:animate-pulse" />
            </div>
          )}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold" aria-live="polite">
              {days.length === 7 ? (
                <>
                  Tuần <span className="tabular-nums">{rangeFmt.format(days[0])}</span> đến <span className="tabular-nums">{rangeFmt.format(days[6])}</span>
                </>
              ) : (
                "Lịch trực tuần"
              )}
            </h2>
            {gapSummary.length > 0 && (
              <Chip className="bg-sos-soft text-sos-ink">
                <TriangleAlert aria-hidden className="size-3.5" />
                {gapSummary.length} ngày phục vụ còn khoảng thiếu trực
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
            <div role="status" aria-label="Đang tải lịch trực…" className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-surface-low motion-safe:animate-pulse" />
              ))}
            </div>
          ) : shifts.isError ? (
            <div className="space-y-3">
              <Notice tone="error">Không tải được lịch trực.</Notice>
              <button type="button" onClick={() => void shifts.refetch()} className={buttonClass.quiet}>
                Thử lại
              </button>
            </div>
          ) : (
            <>
              {/* Desktop / Tablet: Bảng lịch trực */}
              <div className="relative hidden overflow-x-auto overscroll-x-contain rounded-lg border border-line lg:block">
                <SlidingTableHover>
                  <table className="w-full border-collapse text-left text-[13px] leading-5">
                    <thead>
                      <tr className="border-b border-line bg-surface-low text-xs font-semibold text-muted-foreground">
                        <th scope="col" className="w-32 px-4 py-2.5">Ngày</th>
                        <th scope="col" className="px-4 py-2.5">Ca trực</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {days.map((d) => {
                        const iso = toISODate(d)
                        const list = byDay.get(iso) ?? []
                        const hours = openDays.get(dayOfWeek(d))
                        const past = iso < todayISO
                        const gaps = hours && !past ? findUncoveredIntervals(hours.openTime, hours.closeTime, list) : []
                        return (
                          <tr key={iso} className={cn(iso === todayISO && "bg-primary-soft/40")}>
                            <th scope="row" className="px-4 py-3 align-top font-semibold whitespace-nowrap first-letter:uppercase">
                              {dayFmt.format(d)}
                              {iso === todayISO && <span className="block text-xs font-medium text-primary">Hôm nay</span>}
                            </th>
                            <td className="px-4 py-3 align-top">
                              {list.length > 0 ? (
                                <ul className="space-y-2">
                                  {list.map((s) => (
                                    <li key={s.shiftId} className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="font-semibold tabular-nums">
                                          {timeFmt.format(parseApiDate(s.startTime))} đến {timeFmt.format(parseApiDate(s.endTime))}
                                          {(s.primaryInactive || s.backupInactive) && (
                                            <Chip className="ml-2 bg-sos-soft text-sos-ink">Cần đổi người trực</Chip>
                                          )}
                                        </p>
                                        <p className={cn(s.primaryInactive && "font-medium text-sos-ink")}>
                                          <span className="text-muted-foreground">Chính:</span> {s.primary.fullName}
                                          {s.primaryInactive && " (đã khóa/xóa)"}
                                        </p>
                                        <p className={cn(s.backupInactive && "font-medium text-sos-ink")}>
                                          <span className="text-muted-foreground">Dự phòng:</span> {s.backup.fullName}
                                          {s.backupInactive && " (đã khóa/xóa)"}
                                        </p>
                                      </div>
                                      {!past && (
                                        <div className="flex flex-wrap gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => startEdit(s)}
                                            aria-label={`Sửa ca ${dayFmt.format(d)} ${timeFmt.format(parseApiDate(s.startTime))}`}
                                            className={cn(buttonClass.rowQuiet, editing?.shiftId === s.shiftId && "border-primary text-primary")}
                                          >
                                            <Pencil aria-hidden className="mr-1.5 size-3.5" />
                                            Sửa
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setRemoving(s)}
                                            aria-label={`Xóa ca ${dayFmt.format(d)} ${timeFmt.format(parseApiDate(s.startTime))}`}
                                            className={buttonClass.rowDestructive}
                                          >
                                            <Trash2 aria-hidden className="size-3.5" />
                                            Xóa
                                          </button>
                                        </div>
                                      )}
                                    </li>
                                  ))}
                                  {gaps.length > 0 && (
                                    <li className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {gaps.map(([gs, ge]) => (
                                        <Chip key={`${gs}-${ge}`} className="bg-sos-soft text-sos-ink tabular-nums">
                                          <TriangleAlert aria-hidden className="size-3" />
                                          Thiếu trực {gs}–{ge}
                                        </Chip>
                                      ))}
                                    </li>
                                  )}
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
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Chip className="bg-sos-soft text-sos-ink tabular-nums">
                                      <TriangleAlert aria-hidden className="size-3" />
                                      Thiếu trực {hours.openTime.slice(0, 5)}–{hours.closeTime.slice(0, 5)}
                                    </Chip>
                                  </div>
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
                </SlidingTableHover>
              </div>

              {/* Mobile: Danh sách thẻ theo ngày */}
              <ul className="space-y-3 lg:hidden">
                {days.map((d) => {
                  const iso = toISODate(d)
                  const list = byDay.get(iso) ?? []
                  const hours = openDays.get(dayOfWeek(d))
                  const past = iso < todayISO
                  const gaps = hours && !past ? findUncoveredIntervals(hours.openTime, hours.closeTime, list) : []
                  return (
                    <li
                      key={iso}
                      className={cn(
                        "rounded-lg border border-line p-3.5",
                        iso === todayISO && "border-primary/40 bg-primary-soft/30",
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold first-letter:uppercase">
                          {dayFmt.format(d)}
                          {iso === todayISO && <span className="ml-2 text-xs font-medium text-primary">Hôm nay</span>}
                        </p>
                        {hours && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {hours.openTime.slice(0, 5)}–{hours.closeTime.slice(0, 5)}
                          </span>
                        )}
                      </div>
                      {list.length > 0 ? (
                        <div className="space-y-2.5">
                          {list.map((s) => (
                            <div key={s.shiftId} className="rounded-md bg-surface-low/60 p-2.5 text-[13px]">
                              <p className="font-semibold tabular-nums">
                                {timeFmt.format(parseApiDate(s.startTime))} – {timeFmt.format(parseApiDate(s.endTime))}
                                {(s.primaryInactive || s.backupInactive) && (
                                  <Chip className="ml-2 bg-sos-soft text-sos-ink">Cần đổi</Chip>
                                )}
                              </p>
                              <p className={cn("mt-0.5", s.primaryInactive && "font-medium text-sos-ink")}>
                                <span className="text-muted-foreground">Chính:</span> {s.primary.fullName}
                              </p>
                              <p className={cn(s.backupInactive && "font-medium text-sos-ink")}>
                                <span className="text-muted-foreground">Dự phòng:</span> {s.backup.fullName}
                              </p>
                              {!past && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  <button type="button" onClick={() => startEdit(s)} className={buttonClass.rowQuiet}>
                                    <Pencil aria-hidden className="mr-1.5 size-3.5" />
                                    Sửa
                                  </button>
                                  <button type="button" onClick={() => setRemoving(s)} className={buttonClass.rowDestructive}>
                                    <Trash2 aria-hidden className="size-3.5" />
                                    Xóa
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                          {gaps.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {gaps.map(([gs, ge]) => (
                                <Chip key={`${gs}-${ge}`} className="bg-sos-soft text-sos-ink tabular-nums">
                                  Thiếu trực {gs}–{ge}
                                </Chip>
                              ))}
                            </div>
                          )}
                          {!past && (
                            <button type="button" onClick={() => startEdit(null, iso)} className={buttonClass.rowQuiet}>
                              <Plus aria-hidden className="mr-1.5 size-3.5" />
                              Thêm ca trong ngày
                            </button>
                          )}
                        </div>
                      ) : hours && !past ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Chip className="bg-sos-soft text-sos-ink tabular-nums">
                            Thiếu trực {hours.openTime.slice(0, 5)}–{hours.closeTime.slice(0, 5)}
                          </Chip>
                          <button type="button" onClick={() => startEdit(null, iso)} className={buttonClass.rowPrimary}>
                            Thêm ca
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">{hours ? "Không có ca" : "Không phục vụ"}</p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Card>

        <Card title={editing ? "Sửa ca trực" : "Thêm ca trực"} titleId="shift-form-title" className="xl:sticky xl:top-24">
          <form
            ref={formRef}
            noValidate
            onSubmit={onSubmit}
            aria-labelledby="shift-form-title"
            className="space-y-4"
          >
            <div aria-live="polite" className="empty:hidden">
              {formError && <Notice tone="error">{formError}</Notice>}
            </div>

            <Field
              id="shift-date"
              label="Ngày trực"
              error={errors.shiftDate}
              hint={
                selectedDateHours
                  ? `Giờ phục vụ ngày này: ${selectedDateHours.openTime.slice(0, 5)}–${selectedDateHours.closeTime.slice(0, 5)}.`
                  : config.data
                    ? "Ngày này không nằm trong giờ phục vụ đã cấu hình."
                    : undefined
              }
            >
              <input
                {...describedBy("shift-date", errors.shiftDate, "hint")}
                name="shiftDate"
                type="date"
                min={todayISO}
                value={shiftDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className={controlClass}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="shift-start" label="Bắt đầu" error={errors.startTime}>
                <input
                  {...describedBy("shift-start", errors.startTime)}
                  name="startTime"
                  type="time"
                  step={300}
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value)
                    setErrors((prev) => ({ ...prev, startTime: undefined, endTime: undefined }))
                  }}
                  className={controlClass}
                />
              </Field>
              <Field id="shift-end" label="Kết thúc" error={errors.endTime}>
                <input
                  {...describedBy("shift-end", errors.endTime)}
                  name="endTime"
                  type="time"
                  step={300}
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value)
                    setErrors((prev) => ({ ...prev, endTime: undefined }))
                  }}
                  className={controlClass}
                />
              </Field>
            </div>
            <Field id="shift-primary" label="Chuyên viên trực chính" error={errors.primaryCounselorId}>
              <select
                {...describedBy("shift-primary", errors.primaryCounselorId)}
                name="primaryCounselorId"
                value={primaryCounselorId}
                onChange={(e) => {
                  const next = e.target.value
                  setPrimaryCounselorId(next)
                  if (next && next === backupCounselorId) setBackupCounselorId("")
                  setErrors((prev) => ({ ...prev, primaryCounselorId: undefined, backupCounselorId: undefined }))
                }}
                className={selectClass}
              >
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
              <select
                {...describedBy("shift-backup", errors.backupCounselorId, "hint")}
                name="backupCounselorId"
                value={backupCounselorId}
                onChange={(e) => {
                  setBackupCounselorId(e.target.value)
                  setErrors((prev) => ({ ...prev, backupCounselorId: undefined }))
                }}
                className={selectClass}
              >
                <option value="">Chọn chuyên viên</option>
                {counselors.data?.map((c) => (
                  <option
                    key={c.counselorId}
                    value={c.counselorId}
                    disabled={primaryCounselorId !== "" && String(c.counselorId) === primaryCounselorId}
                  >
                    {c.fullName}
                    {primaryCounselorId !== "" && String(c.counselorId) === primaryCounselorId ? " (đang trực chính)" : ""}
                  </option>
                ))}
              </select>
            </Field>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={save.isPending || notEnoughCounselors}
                aria-busy={save.isPending || undefined}
                className={cn(buttonClass.primary, "flex-1")}
              >
                <PendingLabel pending={save.isPending} idle="Lưu ca trực" busy="Đang lưu…" />
              </button>
              {editing ? (
                <button type="button" onClick={() => resetForm()} className={buttonClass.quiet}>
                  Hủy sửa
                </button>
              ) : (
                <button type="button" onClick={() => resetForm()} className={buttonClass.quiet}>
                  Đặt lại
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
        tone="softDanger"
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => setRemoving(null)}
      />

      <ConfirmDialog
        open={confirmCopy}
        title="Sao chép lịch trực từ tuần trước?"
        description={`Hệ thống sẽ sao chép ${copyCandidates.length} ca trực hợp lệ sang các ngày chưa có ca trong tuần này. Các ngày đã có ca, ngày trong quá khứ hoặc chuyên viên đã ngừng hoạt động sẽ được bỏ qua.`}
        confirmLabel={`Sao chép ${copyCandidates.length} ca`}
        pending={copyLastWeek.isPending}
        onConfirm={() => copyLastWeek.mutate(copyCandidates)}
        onClose={() => setConfirmCopy(false)}
      />
    </>
  )
}
