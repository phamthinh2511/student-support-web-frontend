"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { parseApiDate, VN_TIME_ZONE } from "@/lib/format"
import { cn } from "@/lib/utils"
import { ADMIN_CONFIG_QUERY_KEY, adminConfigApi } from "@/lib/api/admin-config"
import { useAdminReady } from "../admin-providers"
import type { AdminConfigView, ApiError, NotifyMethod, ServiceHour, UpdateConfigRequest } from "@/types"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"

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
    label: "Thông báo đẩy (FCM)",
    hint: "Ưu tiên gửi tức thời qua ứng dụng di động; nếu sinh viên chưa có token vẫn có dự phòng phù hợp.",
  },
  {
    value: "EMAIL",
    label: "Email dự phòng + FCM",
    hint: "Người liên hệ vẫn nhận FCM tức thời; đồng thời gửi thêm email SMTP tới sinh viên và nhân sự có địa chỉ email.",
  },
]

const updatedFmt = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short", timeZone: VN_TIME_ZONE })

type Errors = Record<string, string>

export function ConfigView() {
  const ready = useAdminReady()
  const qc = useQueryClient()
  const config = useQuery({ enabled: ready, queryKey: ADMIN_CONFIG_QUERY_KEY, queryFn: () => adminConfigApi.getConfig() })
  // Form dựng lại sau khi lưu nên thông báo thành công giữ ở cấp trang.
  const [saved, setSaved] = useState(false)

  return (
    <>
      <PageHeader title="Cấu hình vận hành" />
      <div aria-live="polite" className="mb-4 empty:mb-0">
        {saved && <Notice tone="success">Đã lưu cấu hình. Các màn hình chuyên viên dùng giá trị mới từ lần tải tiếp theo.</Notice>}
      </div>
      {config.isPending ? (
        <div role="status" aria-label="Đang tải cấu hình…" className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div className="h-96 rounded-xl border border-line bg-card" />
          <div className="h-96 rounded-xl border border-line bg-card" />
        </div>
      ) : config.isError ? (
        <Notice tone="error">Không tải được cấu hình. Tải lại trang để thử lại.</Notice>
      ) : (
        // key: sau khi lưu, form dựng lại từ giá trị mới của máy chủ.
        <ConfigForm
          key={config.data.config.updatedAt ?? "initial"}
          data={config.data}
          onEdit={() => setSaved(false)}
          onSaved={(next) => {
            setSaved(true)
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
  onEdit,
}: {
  data: AdminConfigView
  onSaved: (next: AdminConfigView) => void
  onEdit: () => void
}) {
  const { config, serviceHours } = data
  const hoursByDay = new Map(serviceHours.map((h) => [h.dayOfWeek, h]))
  const formRef = useRef<HTMLFormElement>(null)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const [openDays, setOpenDays] = useState(() => new Set(serviceHours.map((h) => h.dayOfWeek)))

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
      setDirty(false)
      toast.success("Đã lưu cấu hình vận hành.")
      onSaved(next)
    },
    onError: (err: ApiError) => {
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
    save.mutate(req)
  }

  const err = (k: string) => errors[k]

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      onChange={() => {
        setDirty(true)
        setMessage(null)
        onEdit()
      }}
      className="space-y-5"
    >
      <div aria-live="polite">{message && <Notice tone={message.tone}>{message.text}</Notice>}</div>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <Card title="Đơn vị và giờ phục vụ">
          <div className="space-y-4">
            <Field id="unitName" label="Tên đơn vị">
              <input id="unitName" name="unitName" autoComplete="organization" defaultValue={config.unitName ?? ""} placeholder="vd: Phòng Tư vấn Tâm lý Sinh viên…" className={controlClass} />
            </Field>
            <Field id="sessionDurationMinutes" label="Thời lượng buổi tham vấn (phút)" error={err("sessionDurationMinutes")}>
              <input
                {...describedBy("sessionDurationMinutes", err("sessionDurationMinutes"))}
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
                              defaultValue={h?.closeTime.slice(0, 5) ?? "17:30"}
                              className={cn(controlClass, "min-w-0 flex-1 tabular-nums")}
                            />
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">Không phục vụ</span>
                        )}
                      </div>
                      {e && <p className="mt-1 text-xs font-medium text-sos-ink">{e}</p>}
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
                <Field id="backupEscalationMinutes" label="Chuyển dự phòng sau (phút)" error={err("backupEscalationMinutes")}>
                  <input
                    {...describedBy("backupEscalationMinutes", err("backupEscalationMinutes"))}
                    name="backupEscalationMinutes"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={30}
                    defaultValue={config.backupEscalationMinutes}
                    className={cn(controlClass, "tabular-nums")}
                  />
                </Field>
                <Field id="overdueMinutes" label="Đánh dấu quá hạn sau (phút)" error={err("overdueMinutes")}>
                  <input
                    {...describedBy("overdueMinutes", err("overdueMinutes"))}
                    name="overdueMinutes"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={60}
                    defaultValue={config.overdueMinutes}
                    className={cn(controlClass, "tabular-nums")}
                  />
                </Field>
              </div>
              <Field
                id="contactResponseDeadlineMinutes"
                label="Thời hạn chờ người liên hệ phản hồi (phút)"
                error={err("contactResponseDeadlineMinutes")}
                hint="Quá hạn mà chưa có xác nhận thì sự kiện chuyển sang “Cần liên hệ lại”. Các mốc mới áp dụng cho SOS tạo sau khi lưu."
              >
                <input
                  {...describedBy("contactResponseDeadlineMinutes", err("contactResponseDeadlineMinutes"), "hint")}
                  name="contactResponseDeadlineMinutes"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={240}
                  defaultValue={config.contactResponseDeadlineMinutes}
                  className={cn(controlClass, "tabular-nums")}
                />
              </Field>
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
              <p className="mt-2 text-xs text-muted-foreground">Khóa dịch vụ được lưu phía máy chủ, không hiển thị tại đây.</p>
            </fieldset>
          </Card>

          <Card title="Báo cáo">
            <Field
              id="minAggregationThreshold"
              label="Ngưỡng gộp nhóm nhỏ (sinh viên)"
              error={err("minAggregationThreshold")}
              hint="Nhóm có ít hơn ngưỡng này được gộp lên mức tổng hợp rộng hơn để tránh nhận diện cá nhân."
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-card px-4 py-3 shadow-card">
        <button type="submit" disabled={save.isPending} className={buttonClass.primary}>
          {save.isPending ? "Đang lưu…" : "Lưu cấu hình"}
        </button>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {dirty
            ? "Có thay đổi chưa lưu."
            : config.updatedAt
              ? `Cập nhật lần cuối ${updatedFmt.format(parseApiDate(config.updatedAt))}.`
              : "Chưa từng cập nhật."}
        </p>
      </div>
    </form>
  )
}
