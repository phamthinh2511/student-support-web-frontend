"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { parseApiDate, VN_TIME_ZONE } from "@/lib/format"
import { cn } from "@/lib/utils"
import { ADMIN_CONFIG_QUERY_KEY, adminConfigApi } from "@/lib/api/admin-config"
import { useAdminReady } from "../admin-providers"
import type { AdminConfigView, ApiError, NotifyMethod, ServiceHour, UpdateConfigRequest } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, PendingLabel } from "@/components/common/ui"

const DAYS: { dayOfWeek: ServiceHour["dayOfWeek"]; label: string }[] = [
  { dayOfWeek: 1, label: "Thứ Hai" },
  { dayOfWeek: 2, label: "Thứ Ba" },
  { dayOfWeek: 3, label: "Thứ Tư" },
  { dayOfWeek: 4, label: "Thứ Năm" },
  { dayOfWeek: 5, label: "Thứ Sáu" },
  { dayOfWeek: 6, label: "Thứ Bảy" },
  { dayOfWeek: 7, label: "Chủ Nhật" },
]

const NOTIFY_OPTIONS: { value: NotifyMethod; label: string; hint: string }[] = [
  {
    value: "PUSH",
    label: "Thông báo đẩy trên ứng dụng",
    hint: "Ưu tiên gửi tức thời qua ứng dụng di động; khi thiết bị chưa sẵn sàng sẽ dùng kênh dự phòng phù hợp.",
  },
  {
    value: "EMAIL",
    label: "Thông báo đẩy kèm email dự phòng",
    hint: "Người liên hệ vẫn nhận thông báo tức thời trên ứng dụng, đồng thời gửi thêm email tới sinh viên và nhân sự có địa chỉ email.",
  },
]

const updatedFmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone: VN_TIME_ZONE })

type Errors = Record<string, string>

function listChangedLabels(prev: AdminConfigView, next: UpdateConfigRequest): string[] {
  const c = prev.config
  const changes: string[] = []
  if ((c.unitName ?? null) !== next.unitName) changes.push("Tên đơn vị")
  if ((c.emergencyPhone ?? null) !== next.emergencyPhone) changes.push("Đường dây khẩn cấp")
  if ((c.notiMethod ?? "PUSH") !== next.notiMethod) changes.push("Kênh thông báo")
  if (c.sessionDurationMinutes !== next.sessionDurationMinutes) {
    changes.push(`Thời lượng buổi (${c.sessionDurationMinutes} → ${next.sessionDurationMinutes} phút)`)
  }
  if (c.backupEscalationMinutes !== next.backupEscalationMinutes) {
    changes.push(`Chuyển dự phòng (${c.backupEscalationMinutes} → ${next.backupEscalationMinutes} phút)`)
  }
  if (c.overdueMinutes !== next.overdueMinutes) {
    changes.push(`Mốc quá hạn (${c.overdueMinutes} → ${next.overdueMinutes} phút)`)
  }
  if (c.contactResponseDeadlineMinutes !== next.contactResponseDeadlineMinutes) {
    changes.push(`Thời hạn phản hồi (${c.contactResponseDeadlineMinutes} → ${next.contactResponseDeadlineMinutes} phút)`)
  }
  if (c.minAggregationThreshold !== next.minAggregationThreshold) {
    changes.push(`Ngưỡng gộp nhóm (${c.minAggregationThreshold} → ${next.minAggregationThreshold} SV)`)
  }
  const prevHours = prev.serviceHours
    .map((h) => `${h.dayOfWeek}:${h.openTime.slice(0, 5)}-${h.closeTime.slice(0, 5)}`)
    .sort()
    .join("|")
  const nextHours = next.serviceHours
    .map((h) => `${h.dayOfWeek}:${h.openTime.slice(0, 5)}-${h.closeTime.slice(0, 5)}`)
    .sort()
    .join("|")
  if (prevHours !== nextHours) {
    changes.push(`Giờ phục vụ theo ngày (${next.serviceHours.length} ngày mở)`)
  }
  return changes
}

export function ConfigView() {
  const ready = useAdminReady()
  const qc = useQueryClient()
  const config = useQuery({ enabled: ready, queryKey: ADMIN_CONFIG_QUERY_KEY, queryFn: () => adminConfigApi.getConfig() })
  const [resetCount, setResetCount] = useState(0)

  return (
    <>
      <PageHeader title="Cấu hình vận hành" />
      {config.isPending ? (
        <div role="status" aria-label="Đang tải cấu hình…" className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="h-96 rounded-xl border border-line bg-card motion-safe:animate-pulse" />
          <div className="h-96 rounded-xl border border-line bg-card motion-safe:animate-pulse" />
        </div>
      ) : config.isError ? (
        <div className="space-y-3">
          <Notice tone="error">Không tải được cấu hình vận hành.</Notice>
          <button type="button" onClick={() => void config.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : (
        <ConfigForm
          key={`${config.data.config.updatedAt ?? "initial"}-${resetCount}`}
          data={config.data}
          onReset={() => setResetCount((n) => n + 1)}
          onSaved={(next) => {
            qc.setQueryData(ADMIN_CONFIG_QUERY_KEY, next)
            void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
          }}
        />
      )}
    </>
  )
}

function ConfigForm({
  data,
  onSaved,
  onReset,
}: {
  data: AdminConfigView
  onSaved: (next: AdminConfigView) => void
  onReset: () => void
}) {
  const { config, serviceHours } = data
  const hoursByDay = new Map(serviceHours.map((h) => [h.dayOfWeek, h]))
  const formRef = useRef<HTMLFormElement>(null)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ tone: "error"; text: string } | null>(null)
  const [openDays, setOpenDays] = useState(() => new Set(serviceHours.map((h) => h.dayOfWeek)))
  const [pendingSubmit, setPendingSubmit] = useState<{ payload: UpdateConfigRequest; changes: string[] } | null>(null)

  // Theo dõi trực tiếp 3 mốc thời gian SOS để kiểm tra chéo và dựng timeline.
  const [backupMin, setBackupMin] = useState(String(config.backupEscalationMinutes))
  const [overdueMin, setOverdueMin] = useState(String(config.overdueMinutes))
  const [contactMin, setContactMin] = useState(String(config.contactResponseDeadlineMinutes))

  const liveBackup = Number(backupMin)
  const liveOverdue = Number(overdueMin)
  const liveContact = Number(contactMin)
  const liveOrderError = useMemo(() => {
    if (backupMin !== "" && overdueMin !== "" && Number.isInteger(liveBackup) && Number.isInteger(liveOverdue)) {
      if (liveOverdue <= liveBackup) return "Mốc quá hạn phải lớn hơn mốc chuyển dự phòng."
    }
    return undefined
  }, [backupMin, liveBackup, liveOverdue, overdueMin])

  // Cảnh báo khi rời trang mà chưa lưu.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  const save = useMutation({
    mutationFn: (payload: UpdateConfigRequest) => adminConfigApi.updateConfig(payload),
    onSuccess: (next) => {
      setPendingSubmit(null)
      setDirty(false)
      toast.success("Đã lưu cấu hình vận hành. Các màn hình chuyên viên dùng giá trị mới từ lần tải tiếp theo.")
      onSaved(next)
    },
    onError: (err: ApiError) => {
      setPendingSubmit(null)
      const next: Errors = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k] = v[0]
      setErrors(next)
      setMessage({ tone: "error", text: err.message })
      focusFirst(next)
    },
  })

  function focusFirst(errs: Errors) {
    const first = Object.keys(errs)[0]
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"], [data-field="${first}"]`)?.focus()
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const num = (k: string) => Number(String(f.get(k) ?? "").trim() || NaN)
    const req: UpdateConfigRequest = {
      unitName: String(f.get("unitName") ?? "").trim() || null,
      emergencyPhone: String(f.get("emergencyPhone") ?? "").replace(/[\s.-]/g, "") || null,
      notiMethod: (f.get("notiMethod") as NotifyMethod) ?? "PUSH",
      sessionDurationMinutes: num("sessionDurationMinutes"),
      backupEscalationMinutes: num("backupEscalationMinutes"),
      overdueMinutes: num("overdueMinutes"),
      contactResponseDeadlineMinutes: num("contactResponseDeadlineMinutes"),
      minAggregationThreshold: num("minAggregationThreshold"),
      serviceHours: DAYS.filter((d) => openDays.has(d.dayOfWeek)).map((d) => ({
        dayOfWeek: d.dayOfWeek,
        openTime: `${f.get(`open-${d.dayOfWeek}`)}:00`,
        closeTime: `${f.get(`close-${d.dayOfWeek}`)}:00`,
      })),
    }
    setErrors({})
    setMessage(null)
    const next: Errors = {}
    const checkInt = (key: keyof UpdateConfigRequest, min: number, max: number, label: string) => {
      const v = req[key] as number
      if (!Number.isInteger(v) || v < min || v > max) next[key] = `${label} phải là số nguyên từ ${min} đến ${max}.`
    }
    checkInt("sessionDurationMinutes", 15, 240, "Thời lượng buổi")
    checkInt("backupEscalationMinutes", 1, 30, "Mốc chuyển dự phòng")
    checkInt("overdueMinutes", 2, 60, "Mốc quá hạn")
    checkInt("contactResponseDeadlineMinutes", 5, 240, "Thời hạn phản hồi")
    checkInt("minAggregationThreshold", 2, 50, "Ngưỡng gộp nhóm")
    if (!next.overdueMinutes && !next.backupEscalationMinutes && req.overdueMinutes <= req.backupEscalationMinutes) {
      next.overdueMinutes = "Mốc quá hạn phải lớn hơn mốc chuyển dự phòng."
    }
    if (req.emergencyPhone && !/^\+?[0-9]{3,15}$/.test(req.emergencyPhone)) {
      next.emergencyPhone = "Số điện thoại gồm 3 đến 15 chữ số."
    }
    for (const h of req.serviceHours) {
      if (h.closeTime <= h.openTime) {
        next[`serviceHours.${h.dayOfWeek}`] = "Giờ đóng cửa phải sau giờ mở cửa."
      }
    }
    if (Object.keys(next).length > 0) {
      setErrors(next)
      focusFirst(next)
      return
    }
    const changes = listChangedLabels(data, req)
    setPendingSubmit({ payload: req, changes })
  }

  const err = (k: string) => errors[k]
  const overdueError = err("overdueMinutes") ?? liveOrderError

  return (
    <>
      <form
        ref={formRef}
        noValidate
        onSubmit={onSubmit}
        onChange={() => {
          setDirty(true)
          setMessage(null)
        }}
        className="space-y-5"
      >
        <div aria-live="polite" className="empty:hidden">
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
        </div>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
          <Card title="Đơn vị và giờ phục vụ">
            <div className="space-y-4">
              <Field id="unitName" label="Tên đơn vị">
                <input
                  id="unitName"
                  name="unitName"
                  autoComplete="organization"
                  defaultValue={config.unitName ?? ""}
                  placeholder="vd: Phòng Tư vấn Tâm lý Sinh viên…"
                  className={controlClass}
                />
              </Field>
              <Field
                id="sessionDurationMinutes"
                label="Thời lượng buổi tham vấn (phút)"
                error={err("sessionDurationMinutes")}
                hint="Từ 15 đến 240 phút."
              >
                <input
                  {...describedBy("sessionDurationMinutes", err("sessionDurationMinutes"), "hint")}
                  name="sessionDurationMinutes"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  max={240}
                  step={5}
                  defaultValue={config.sessionDurationMinutes}
                  className={cn(controlClass, "tabular-nums")}
                />
              </Field>

              <fieldset>
                <legend className="mb-2 text-[13px] leading-[18px] font-medium">Giờ phục vụ theo ngày</legend>
                <div className="divide-y divide-line rounded-lg border border-line">
                  {DAYS.map(({ dayOfWeek, label }) => {
                    const h = hoursByDay.get(dayOfWeek)
                    const isOpen = openDays.has(dayOfWeek)
                    const e = err(`serviceHours.${dayOfWeek}`)
                    const errorId = `serviceHours-${dayOfWeek}-error`
                    return (
                      <div key={dayOfWeek} className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <label className="flex min-h-11 w-28 shrink-0 cursor-pointer items-center gap-2.5 text-sm">
                            <input
                              type="checkbox"
                              checked={isOpen}
                              onChange={(ev) => {
                                const next = new Set(openDays)
                                if (ev.target.checked) next.add(dayOfWeek)
                                else next.delete(dayOfWeek)
                                setOpenDays(next)
                              }}
                              className="size-5 cursor-pointer accent-primary"
                            />
                            {label}
                          </label>
                          {isOpen ? (
                            <div className="flex min-w-0 flex-1 basis-56 items-center gap-2" data-field={`serviceHours.${dayOfWeek}`} tabIndex={-1}>
                              <input
                                name={`open-${dayOfWeek}`}
                                type="time"
                                step={300}
                                aria-label={`${label}: giờ mở cửa`}
                                aria-invalid={e ? true : undefined}
                                aria-describedby={e ? errorId : undefined}
                                defaultValue={h?.openTime.slice(0, 5) ?? "07:30"}
                                className={cn(controlClass, "min-w-0 flex-1 tabular-nums")}
                              />
                              <span className="text-sm text-muted-foreground">đến</span>
                              <input
                                name={`close-${dayOfWeek}`}
                                type="time"
                                step={300}
                                aria-label={`${label}: giờ đóng cửa`}
                                aria-invalid={e ? true : undefined}
                                aria-describedby={e ? errorId : undefined}
                                defaultValue={h?.closeTime.slice(0, 5) ?? "17:30"}
                                className={cn(controlClass, "min-w-0 flex-1 tabular-nums")}
                              />
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">Không phục vụ</span>
                          )}
                        </div>
                        {e && (
                          <p id={errorId} className="mt-1 text-xs font-medium text-sos-ink">
                            {e}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Ngoài giờ phục vụ, SOS vẫn được ghi nhận nhưng không cam kết phản hồi tức thời.</p>
              </fieldset>
            </div>
          </Card>

          <div className="space-y-5">
            <Card title="Khẩn cấp và leo thang">
              <div className="space-y-4">
                <Field id="emergencyPhone" label="Đường dây khẩn cấp của trường" error={err("emergencyPhone")}>
                  <input
                    {...describedBy("emergencyPhone", err("emergencyPhone"))}
                    name="emergencyPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    defaultValue={config.emergencyPhone ?? ""}
                    placeholder="vd: 0900000115…"
                    className={cn(controlClass, "tabular-nums")}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    id="backupEscalationMinutes"
                    label="Chuyển dự phòng sau (phút)"
                    error={err("backupEscalationMinutes")}
                    hint="Từ 1 đến 30 phút."
                  >
                    <input
                      {...describedBy("backupEscalationMinutes", err("backupEscalationMinutes"), "hint")}
                      name="backupEscalationMinutes"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={30}
                      value={backupMin}
                      onChange={(e) => setBackupMin(e.target.value)}
                      className={cn(controlClass, "tabular-nums")}
                    />
                  </Field>
                  <Field
                    id="overdueMinutes"
                    label="Đánh dấu quá hạn sau (phút)"
                    error={overdueError}
                    hint="Từ 2 đến 60 phút."
                  >
                    <input
                      {...describedBy("overdueMinutes", overdueError, "hint")}
                      name="overdueMinutes"
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={60}
                      value={overdueMin}
                      onChange={(e) => setOverdueMin(e.target.value)}
                      className={cn(controlClass, "tabular-nums")}
                    />
                  </Field>
                </div>
                <Field
                  id="contactResponseDeadlineMinutes"
                  label="Thời hạn chờ người liên hệ phản hồi (phút)"
                  error={err("contactResponseDeadlineMinutes")}
                  hint="Từ 5 đến 240 phút. Quá hạn chưa xác nhận sẽ chuyển sang “Cần liên hệ lại”. Áp dụng cho SOS tạo sau khi lưu."
                >
                  <input
                    {...describedBy("contactResponseDeadlineMinutes", err("contactResponseDeadlineMinutes"), "hint")}
                    name="contactResponseDeadlineMinutes"
                    type="number"
                    inputMode="numeric"
                    min={5}
                    max={240}
                    value={contactMin}
                    onChange={(e) => setContactMin(e.target.value)}
                    className={cn(controlClass, "tabular-nums")}
                  />
                </Field>

                {/* Timeline leo thang SOS trực tiếp */}
                <div className="rounded-lg border border-line bg-surface-low/60 p-3">
                  <p className="mb-2 text-xs font-semibold text-foreground">Luồng leo thang SOS dự kiến</p>
                  <ol className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <li className="rounded-md border border-line bg-card px-2.5 py-2">
                      <span className="block font-semibold text-primary tabular-nums">0 phút</span>
                      <span className="text-muted-foreground">Gửi SOS</span>
                    </li>
                    <li className="rounded-md border border-line bg-card px-2.5 py-2">
                      <span className="block font-semibold text-secondary-ink tabular-nums">
                        {Number.isFinite(liveBackup) && backupMin !== "" ? `${liveBackup} phút` : "—"}
                      </span>
                      <span className="text-muted-foreground">Chuyển dự phòng</span>
                    </li>
                    <li className={cn("rounded-md border bg-card px-2.5 py-2", liveOrderError ? "border-sos/50 bg-sos-soft/40" : "border-line")}>
                      <span className="block font-semibold text-sos-ink tabular-nums">
                        {Number.isFinite(liveOverdue) && overdueMin !== "" ? `${liveOverdue} phút` : "—"}
                      </span>
                      <span className="text-muted-foreground">Đánh dấu quá hạn</span>
                    </li>
                    <li className="rounded-md border border-line bg-card px-2.5 py-2">
                      <span className="block font-semibold text-foreground tabular-nums">
                        {Number.isFinite(liveContact) && contactMin !== "" ? `${liveContact} phút` : "—"}
                      </span>
                      <span className="text-muted-foreground">Cần liên hệ lại</span>
                    </li>
                  </ol>
                </div>
              </div>
            </Card>

            <Card title="Kênh thông báo">
              <fieldset>
                <legend className="sr-only">Kênh gửi thông báo</legend>
                <div className="space-y-2">
                  {NOTIFY_OPTIONS.map((o) => (
                    <label
                      key={o.value}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 transition-colors has-checked:border-primary has-checked:bg-primary-soft/50"
                    >
                      <input type="radio" name="notiMethod" value={o.value} defaultChecked={(config.notiMethod ?? "PUSH") === o.value} className="mt-0.5 size-5 accent-primary" />
                      <span>
                        <span className="block text-sm font-medium">{o.label}</span>
                        <span className="block text-xs text-muted-foreground">{o.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Khóa kết nối dịch vụ được bảo mật phía máy chủ và không hiển thị tại đây.</p>
              </fieldset>
            </Card>

            <Card title="Báo cáo">
              <Field
                id="minAggregationThreshold"
                label="Ngưỡng gộp nhóm nhỏ (sinh viên)"
                error={err("minAggregationThreshold")}
                hint="Từ 2 đến 50 sinh viên. Nhóm nhỏ hơn ngưỡng này được gộp lên mức tổng hợp rộng hơn để tránh nhận diện cá nhân."
              >
                <input
                  {...describedBy("minAggregationThreshold", err("minAggregationThreshold"), "hint")}
                  name="minAggregationThreshold"
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={50}
                  defaultValue={config.minAggregationThreshold}
                  className={cn(controlClass, "tabular-nums")}
                />
              </Field>
            </Card>
          </div>
        </div>

        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-line bg-card px-4 py-3 shadow-card",
            dirty && "sticky bottom-3 z-20 border-primary/40 shadow-float",
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={save.isPending} aria-busy={save.isPending || undefined} className={buttonClass.primary}>
              <PendingLabel pending={save.isPending} idle="Lưu cấu hình" busy="Đang lưu…" />
            </button>
            {dirty && (
              <button type="button" onClick={onReset} disabled={save.isPending} className={buttonClass.quiet}>
                Hủy thay đổi
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {dirty
              ? "Có thay đổi chưa lưu."
              : config.updatedAt
                ? `Cập nhật lần cuối ${updatedFmt.format(parseApiDate(config.updatedAt))}.`
                : "Chưa từng cập nhật."}
          </p>
        </div>
      </form>

      <ConfirmDialog
        open={pendingSubmit !== null}
        title="Xác nhận lưu cấu hình vận hành?"
        tone={pendingSubmit?.payload.serviceHours.length === 0 ? "softDanger" : "primary"}
        confirmLabel="Xác nhận lưu"
        pending={save.isPending}
        description={
          pendingSubmit && (
            <div className="space-y-2.5 text-sm">
              {pendingSubmit.payload.serviceHours.length === 0 && (
                <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  Cảnh báo: Bạn đang tắt toàn bộ giờ phục vụ cả tuần (0 ngày mở). SOS ngoài giờ sẽ không cam kết phản hồi tức thời.
                </p>
              )}
              {pendingSubmit.changes.length > 0 ? (
                <>
                  <p>Các mục sẽ cập nhật:</p>
                  <ul className="list-disc space-y-1 pl-5 text-foreground">
                    {pendingSubmit.changes.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>Không có thay đổi khác so với cấu hình hiện tại. Bạn vẫn muốn lưu lại?</p>
              )}
            </div>
          )
        }
        onConfirm={() => pendingSubmit && save.mutate(pendingSubmit.payload)}
        onClose={() => setPendingSubmit(null)}
      />
    </>
  )
}
