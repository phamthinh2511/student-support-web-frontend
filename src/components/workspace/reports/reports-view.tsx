"use client"

import Link from "next/link"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useCallback, useEffect, useMemo, useState } from "react"
import { reportsApi } from "@/lib/api/reports"
import { APPOINTMENT_STATUS_LABEL, REPORT_TYPE_LABEL, REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { addDays, dateFmt, fromISODate, parseApiDate, timeFmt, toISODate, vnParts } from "@/lib/format"
import { cn } from "@/lib/utils"
import { selectUser, useAuthStore } from "@/stores"
import type {
  ApiError,
  AppointmentStatus,
  ReportExportResult,
  ReportMeta,
  ReportQuery,
  ReportResponse,
  ReportType,
} from "@/types"
import { buttonClass, Card, controlClass, Field, Notice, PageHeader, selectClass, useSearchParamState } from "@/components/common/ui"
import { useAdminReady } from "@/components/admin/admin-providers"
import { Chip, EmptyState, SkeletonRows } from "../panel"
import { RequestStatusChip } from "../status"
import { useCounselorReady } from "../workspace-providers"
import { AppointmentsCharts } from "./appointments-charts"
import { EmergencyAlertsChart } from "./emergency-alerts-chart"
import { SupportDemandChart } from "./support-demand-chart"

const COUNSELOR_REPORT_TYPES: ReportType[] = [
  "SUPPORT_DEMAND",
  "APPOINTMENTS",
  "EMERGENCY_ALERTS",
  "ACTIVE_PROFILES",
]

const ADMIN_REPORT_TYPES: ReportType[] = ["SUPPORT_DEMAND", "APPOINTMENTS"]

const APPOINTMENT_STATUS_KEYS: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "RESCHEDULE_REQUESTED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "EXPIRED",
]

function buildPresetRange(preset: "thisMonth" | "last3Months" | "thisYear", todayIso: string): { periodFrom: string; periodTo: string } {
  const today = fromISODate(todayIso)
  const p = vnParts(today)
  const pad2 = (n: number) => String(n).padStart(2, "0")
  if (preset === "last3Months") {
    const startYear = p.month <= 2 ? p.year - 1 : p.year
    const startMonth = ((p.month - 3 + 12) % 12) + 1
    return {
      periodFrom: `${startYear}-${pad2(startMonth)}-01`,
      periodTo: todayIso,
    }
  }
  if (preset === "thisYear") {
    return {
      periodFrom: `${p.year}-01-01`,
      periodTo: todayIso,
    }
  }
  return {
    periodFrom: `${p.year}-${pad2(p.month)}-01`,
    periodTo: todayIso,
  }
}

function defaultQuery(todayIso: string): ReportQuery {
  const { periodFrom, periodTo } = buildPresetRange("thisMonth", todayIso)
  return {
    reportType: "SUPPORT_DEMAND",
    periodFrom,
    periodTo,
  }
}

function formatDateTimeSafe(iso: string | undefined): string {
  if (!iso) return "—"
  const d = parseApiDate(iso)
  return Number.isNaN(d.getTime()) ? "—" : `${dateFmt.format(d)} ${timeFmt.format(d)}`
}

function getReportMeta(report: ReportResponse | undefined): ReportMeta | undefined {
  return report?.data.meta
}

export function CounselorReportsView() {
  const ready = useCounselorReady()
  return <ReportsView audience="COUNSELOR" ready={ready} />
}

export function AdminReportsView() {
  const ready = useAdminReady()
  return <ReportsView audience="ADMIN" ready={ready} />
}

export function ReportsView({
  audience = "COUNSELOR",
  ready = true,
}: {
  audience?: "COUNSELOR" | "ADMIN"
  ready?: boolean
}) {
  const user = useAuthStore(selectUser)
  const allowedTypes = audience === "ADMIN" ? ADMIN_REPORT_TYPES : COUNSELOR_REPORT_TYPES
  const { params, set } = useSearchParamState()

  const [todayIso, setTodayIso] = useState("")
  useEffect(() => {
    setTodayIso(toISODate(new Date()))
  }, [])

  const parseUrlQuery = useCallback((): ReportQuery | null => {
    if (!todayIso) return null
    const def = defaultQuery(todayIso)
    const rawType = params.get("type") as ReportType | null
    const reportType = rawType && allowedTypes.includes(rawType) ? rawType : def.reportType
    const rawFrom = params.get("from")
    const rawTo = params.get("to")
    const rawCid = params.get("counselorId")
    const cidNum = rawCid && Number(rawCid) > 0 ? Number(rawCid) : undefined
    return {
      reportType,
      periodFrom: rawFrom && /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : def.periodFrom,
      periodTo: rawTo && /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : def.periodTo,
      counselorId: reportType === "APPOINTMENTS" ? cidNum : undefined,
    }
  }, [allowedTypes, params, todayIso])

  const [query, setQuery] = useState<ReportQuery>({
    reportType: allowedTypes[0] ?? "SUPPORT_DEMAND",
    periodFrom: "",
    periodTo: "",
  })
  const [draftType, setDraftType] = useState<ReportType>(query.reportType)
  const [draftFrom, setDraftFrom] = useState<string>("")
  const [draftTo, setDraftTo] = useState<string>("")
  const [draftCounselorId, setDraftCounselorId] = useState<string>("")
  const [validationError, setValidationError] = useState<string | null>(null)
  const [lastExport, setLastExport] = useState<ReportExportResult | null>(null)

  const urlKey = params.toString()
  useEffect(() => {
    const next = parseUrlQuery()
    if (!next) return
    setQuery((prev) =>
      prev.reportType === next.reportType &&
      prev.periodFrom === next.periodFrom &&
      prev.periodTo === next.periodTo &&
      prev.counselorId === next.counselorId
        ? prev
        : next,
    )
    setDraftType(next.reportType)
    setDraftFrom(next.periodFrom)
    setDraftTo(next.periodTo)
    setDraftCounselorId(next.counselorId ? String(next.counselorId) : "")
  }, [parseUrlQuery, urlKey])

  const counselorsQuery = useQuery({
    enabled: ready && draftType === "APPOINTMENTS",
    queryKey: ["report", "counselors"],
    queryFn: () => reportsApi.listCounselors(),
    staleTime: 5 * 60_000,
    retry: false,
  })

  const report = useQuery({
    enabled: ready && Boolean(query.periodFrom && query.periodTo),
    queryKey: ["report", audience, query],
    queryFn: () => reportsApi.getReport(query),
    retry: false,
  })

  const exportPdf = useMutation({
    mutationFn: () => {
      if (query.reportType === "ACTIVE_PROFILES") {
        const snapshotDate = report.data?.reportType === "ACTIVE_PROFILES" && report.data.data.meta?.periodTo
          ? report.data.data.meta.periodTo
          : toISODate(new Date())
        return reportsApi.logExport({
          reportType: "ACTIVE_PROFILES",
          periodFrom: snapshotDate,
          periodTo: snapshotDate,
        })
      }
      return reportsApi.logExport(query)
    },
    // Ghi nhật ký server rồi mở hộp thoại in lưu PDF, không tạo URL công khai.
    onSuccess: (result) => {
      setLastExport(result)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => window.print())
      })
    },
  })

  const counselorOptions = useMemo(() => {
    const map = new Map<number, { counselorId: number; fullName: string }>()
    for (const c of counselorsQuery.data ?? []) {
      map.set(c.counselorId, c)
    }
    if (report.data?.reportType === "APPOINTMENTS") {
      for (const c of report.data.data.availableCounselors ?? []) {
        map.set(c.counselorId, c)
      }
    }
    return [...map.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"))
  }, [counselorsQuery.data, report.data])

  const meta = getReportMeta(report.data)
  const threshold = meta?.minAggregationThreshold ?? 5
  const exportedAtLabel = formatDateTimeSafe(lastExport?.exportedAt ?? meta?.generatedAt)
  const exportedByLabel = lastExport?.exportedBy ?? meta?.generatedBy ?? user?.displayName ?? "—"
  const isDraftSnapshot = draftType === "ACTIVE_PROFILES"
  const isQuerySnapshot = query.reportType === "ACTIVE_PROFILES"
  const snapshotIso = meta?.periodTo ?? query.periodTo
  const periodLabel = isQuerySnapshot
    ? snapshotIso
      ? `Tính đến ${dateFmt.format(fromISODate(snapshotIso))}`
      : "—"
    : query.periodFrom && query.periodTo
      ? `${dateFmt.format(fromISODate(query.periodFrom))} – ${dateFmt.format(fromISODate(query.periodTo))}`
      : "—"
  const selectedCounselorName = useMemo(() => {
    if (query.reportType !== "APPOINTMENTS") return null
    if (query.counselorId === undefined) return "Tất cả chuyên viên"
    const fromOptions = counselorOptions.find((c) => c.counselorId === query.counselorId)?.fullName
    if (fromOptions) return fromOptions
    if (report.data?.reportType === "APPOINTMENTS") {
      return report.data.data.byCounselor.find((c) => c.counselorId === query.counselorId)?.fullName ?? `Chuyên viên #${query.counselorId}`
    }
    return `Chuyên viên #${query.counselorId}`
  }, [counselorOptions, query.counselorId, query.reportType, report.data])

  const scopeLabel = useMemo(() => {
    if (query.reportType === "APPOINTMENTS") return selectedCounselorName
    if (query.reportType === "ACTIVE_PROFILES") return `Hồ sơ phụ trách của ${exportedByLabel}`
    return null
  }, [exportedByLabel, query.reportType, selectedCounselorName])

  const draftEffectiveCounselorId =
    draftType === "APPOINTMENTS" && draftCounselorId ? Number(draftCounselorId) : undefined
  const isDirty =
    draftType === "ACTIVE_PROFILES"
      ? query.reportType !== "ACTIVE_PROFILES"
      : draftType !== query.reportType ||
        draftFrom !== query.periodFrom ||
        draftTo !== query.periodTo ||
        draftEffectiveCounselorId !== query.counselorId

  const applyRangeAndFetch = (nextType: ReportType, nextFrom: string, nextTo: string, nextCounselorId?: string) => {
    if (nextType === "ACTIVE_PROFILES") {
      setValidationError(null)
      setLastExport(null)
      exportPdf.reset()
      const todayIso = toISODate(new Date())
      const nextQuery: ReportQuery = {
        reportType: "ACTIVE_PROFILES",
        periodFrom: todayIso,
        periodTo: todayIso,
        counselorId: undefined,
      }
      set({ type: "ACTIVE_PROFILES", from: null, to: null, counselorId: null })
      if (query.reportType === "ACTIVE_PROFILES") {
        void report.refetch()
      } else {
        setQuery(nextQuery)
      }
      return
    }

    if (!nextFrom || !nextTo || nextTo < nextFrom) {
      setValidationError("Chọn khoảng thời gian hợp lệ: “Đến ngày” không trước “Từ ngày”.")
      return
    }
    const [fy, fm] = nextFrom.split("-").map(Number)
    const [ty, tm] = nextTo.split("-").map(Number)
    if ((ty - fy) * 12 + (tm - fm) > 35) {
      setValidationError("Khoảng thời gian báo cáo tối đa là 36 tháng.")
      return
    }
    const resolvedCid = nextType === "APPOINTMENTS" && nextCounselorId ? Number(nextCounselorId) : undefined
    setValidationError(null)
    setLastExport(null)
    exportPdf.reset()
    set({
      type: nextType,
      from: nextFrom,
      to: nextTo,
      counselorId: resolvedCid ? String(resolvedCid) : null,
    })
    setQuery({
      reportType: nextType,
      periodFrom: nextFrom,
      periodTo: nextTo,
      counselorId: resolvedCid,
    })
  }

  const presetRanges = todayIso
    ? {
        thisMonth: buildPresetRange("thisMonth", todayIso),
        last3Months: buildPresetRange("last3Months", todayIso),
        thisYear: buildPresetRange("thisYear", todayIso),
      }
    : null
  const activePreset = presetRanges
    ? (["thisMonth", "last3Months", "thisYear"] as const).find(
        (p) => presetRanges[p].periodFrom === draftFrom && presetRanges[p].periodTo === draftTo,
      )
    : undefined

  const applyPreset = (preset: "thisMonth" | "last3Months" | "thisYear") => {
    if (!presetRanges) return
    const { periodFrom, periodTo } = presetRanges[preset]
    setDraftFrom(periodFrom)
    setDraftTo(periodTo)
    applyRangeAndFetch(draftType, periodFrom, periodTo, draftCounselorId)
  }

  const canExportPdf =
    Boolean(report.data) && !report.isError && !report.isFetching && !validationError && !exportPdf.isPending && !isDirty

  return (
    <>
      <PageHeader
        title={audience === "ADMIN" ? "Báo cáo thống kê" : "Báo cáo"}
        actions={
          <div className="flex flex-col items-end gap-1 print:hidden">
            <button
              type="button"
              className={buttonClass.quiet}
              disabled={!canExportPdf}
              aria-busy={exportPdf.isPending || undefined}
              title={isDirty ? "Bấm Xem báo cáo để cập nhật số liệu trước khi in" : undefined}
              onClick={() => exportPdf.mutate()}
            >
              {exportPdf.isPending ? "Đang chuẩn bị…" : "In / Lưu PDF"}
            </button>
            <span className="text-xs text-muted-foreground">
              Chọn “Lưu dưới dạng PDF” trong hộp thoại in.
            </span>
          </div>
        }
      />

      <div className="space-y-5">
        <Card className="p-4 print:hidden">
          <form
            className="grid grid-cols-1 items-end gap-3.5 md:grid-cols-12"
            onSubmit={(e) => {
              e.preventDefault()
              applyRangeAndFetch(draftType, draftFrom, draftTo, draftCounselorId)
            }}
          >
            {audience === "ADMIN" ? (
              <div className={cn("space-y-1.5", draftType === "APPOINTMENTS" ? "md:col-span-3" : "md:col-span-4")}>
                <span className="block text-[13px] leading-[18px] font-medium">Loại báo cáo</span>
                <div role="group" aria-label="Chọn loại báo cáo" className="grid grid-cols-2 gap-1 rounded-lg border border-input bg-surface-low/60 p-1">
                  {allowedTypes.map((t) => {
                    const active = draftType === t
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setDraftType(t)
                          const nextCid = t === "APPOINTMENTS" ? draftCounselorId : ""
                          if (t !== "APPOINTMENTS") setDraftCounselorId("")
                          applyRangeAndFetch(t, draftFrom, draftTo, nextCid)
                        }}
                        className={cn(
                          "min-h-9 rounded-md px-2 text-xs font-semibold transition-colors",
                          active
                            ? "bg-card text-primary shadow-card"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {REPORT_TYPE_LABEL[t]}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <Field
                id="report-type"
                label="Loại báo cáo"
                className={draftType === "APPOINTMENTS" ? "md:col-span-3" : "md:col-span-4"}
              >
                <select
                  id="report-type"
                  name="reportType"
                  value={draftType}
                  onChange={(e) => {
                    const next = e.target.value as ReportType
                    setDraftType(next)
                    const nextCid = next === "APPOINTMENTS" ? draftCounselorId : ""
                    if (next !== "APPOINTMENTS") {
                      setDraftCounselorId("")
                    }
                    if (next === "ACTIVE_PROFILES") {
                      setValidationError(null)
                    }
                    applyRangeAndFetch(next, draftFrom, draftTo, nextCid)
                  }}
                  className={selectClass}
                >
                  {allowedTypes.map((t) => (
                    <option key={t} value={t}>
                      {REPORT_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {draftType === "APPOINTMENTS" && (
              <Field id="report-counselor" label="Chuyên viên" className="md:col-span-3">
                <select
                  id="report-counselor"
                  name="counselorId"
                  value={draftCounselorId}
                  onChange={(e) => {
                    const nextCid = e.target.value
                    setDraftCounselorId(nextCid)
                    applyRangeAndFetch(draftType, draftFrom, draftTo, nextCid)
                  }}
                  className={selectClass}
                >
                  <option value="">Tất cả chuyên viên</option>
                  {counselorOptions.map((c) => (
                    <option key={c.counselorId} value={String(c.counselorId)}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {isDraftSnapshot ? (
              <div className="md:col-span-6 rounded-lg border border-line bg-surface-low/60 px-3 py-2 text-xs text-muted-foreground">
                Báo cáo tức thời: toàn bộ hồ sơ đang hỗ trợ do bạn phụ trách tại thời điểm hiện tại.
              </div>
            ) : (
              <>
                <Field
                  id="report-from"
                  label="Từ ngày"
                  className={draftType === "APPOINTMENTS" ? "md:col-span-2" : "md:col-span-3"}
                >
                  <input
                    id="report-from"
                    name="periodFrom"
                    type="date"
                    value={draftFrom}
                    onChange={(e) => setDraftFrom(e.target.value)}
                    className={controlClass}
                  />
                </Field>

                <Field
                  id="report-to"
                  label="Đến ngày"
                  className={draftType === "APPOINTMENTS" ? "md:col-span-2" : "md:col-span-3"}
                >
                  <input
                    id="report-to"
                    name="periodTo"
                    type="date"
                    value={draftTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                    className={controlClass}
                  />
                </Field>
              </>
            )}

            <button type="submit" className={cn(buttonClass.primary, "md:col-span-2")}>
              Xem báo cáo
            </button>
          </form>

          {(!isDraftSnapshot || isDirty) && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              {!isDraftSnapshot ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Kỳ nhanh:</span>
                  {(
                    [
                      ["thisMonth", "Tháng này"],
                      ["last3Months", "3 tháng gần nhất"],
                      ["thisYear", "Năm nay"],
                    ] as const
                  ).map(([preset, label]) => {
                    const isSelected = activePreset === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => applyPreset(preset)}
                        className={cn(
                          buttonClass.rowQuiet,
                          isSelected && "border-primary bg-primary-soft font-semibold text-accent-foreground",
                        )}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span />
              )}
              {isDirty && (
                <p className="text-xs font-medium text-secondary-ink">
                  Bộ lọc đã thay đổi — bấm “Xem báo cáo” để cập nhật số liệu.
                </p>
              )}
            </div>
          )}

          {audience === "ADMIN" && (
            <p className="mt-2.5 text-xs text-muted-foreground">
              Theo phân quyền bảo mật, Quản trị viên chỉ xem thống kê tổng hợp về nhu cầu hỗ trợ và lịch hẹn (không hiển thị dữ liệu xử lý cảnh báo khẩn cấp hay hồ sơ chuyên môn).
            </p>
          )}
        </Card>

        {draftType === "APPOINTMENTS" && counselorsQuery.isError && (
          <div className="print:hidden">
            <Notice tone="info">
              Không tải được danh sách chuyên viên đầy đủ cho bộ lọc. Bạn vẫn có thể xem báo cáo tổng hợp.
            </Notice>
          </div>
        )}

        {validationError && <Notice tone="error">{validationError}</Notice>}

        {exportPdf.isError && (
          <Notice tone="error">{(exportPdf.error as unknown as ApiError)?.message ?? "Không ghi nhận được lượt xuất báo cáo."}</Notice>
        )}

        {lastExport && (
          <div className="print:hidden">
            <Notice tone="success">
              Đã ghi nhật ký in / lưu PDF ({REPORT_TYPE_LABEL[lastExport.reportType]}) lúc {formatDateTimeSafe(lastExport.exportedAt)} bởi{" "}
              <span className="font-semibold" translate="no">
                {lastExport.exportedBy}
              </span>
              .
            </Notice>
          </div>
        )}

        {/* Khối thông tin đầu trang khi xem & in PDF (kỳ dữ liệu, ngày tạo, người xuất) */}
        {report.data && !report.isError && (
          <section
            aria-label="Thông tin báo cáo"
            className="report-print-header rounded-xl border border-line bg-surface-low px-4 py-3 text-xs shadow-card print:shadow-none"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <span className="text-muted-foreground">Báo cáo: </span>
                  <span className="font-semibold text-foreground">{REPORT_TYPE_LABEL[query.reportType]}</span>
                </span>
                {scopeLabel && (
                  <span>
                    <span className="text-muted-foreground">Phạm vi: </span>
                    <span className="font-semibold text-foreground" translate="no">
                      {scopeLabel}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                <span>
                  <span className="text-muted-foreground">Kỳ dữ liệu: </span>
                  <span className="font-semibold text-foreground tabular-nums">{periodLabel}</span>
                </span>
                <span>
                  <span className="text-muted-foreground">Ngày tạo: </span>
                  <span className="font-semibold text-foreground tabular-nums">{exportedAtLabel}</span>
                </span>
                <span>
                  <span className="text-muted-foreground">Người xuất: </span>
                  <span className="font-semibold text-foreground" translate="no">
                    {exportedByLabel}
                  </span>
                </span>
              </div>
            </div>
          </section>
        )}

        <div aria-live="polite">
          {report.isError ? (
            <div className="space-y-3">
              <Notice tone="error">{(report.error as unknown as ApiError)?.message ?? "Không tải được báo cáo."}</Notice>
              <button type="button" onClick={() => void report.refetch()} className={buttonClass.quiet}>
                Thử lại
              </button>
            </div>
          ) : !report.data ? (
            <SkeletonRows rows={3} className="h-24 rounded-xl" />
          ) : (
            <ReportBody report={report.data} threshold={threshold} todayIso={todayIso} />
          )}
        </div>

        <footer className="flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-3 text-xs text-muted-foreground print:border-0 print:px-0">
          {query.reportType === "SUPPORT_DEMAND" ? (
            <span>Nhóm dưới {threshold} sinh viên duy nhất được gộp lên mức tổng hợp rộng hơn để bảo vệ quyền riêng tư.</span>
          ) : query.reportType === "APPOINTMENTS" ? (
            <span>Tổng theo trạng thái, theo tháng và theo chuyên viên luôn đối chiếu khớp nhau.</span>
          ) : query.reportType === "EMERGENCY_ALERTS" ? (
            <span>Không bỏ sót sự kiện chưa tiếp nhận, quá hạn hoặc cần liên hệ lại kể cả tạo trước kỳ.</span>
          ) : (
            <span>Chỉ hiển thị hồ sơ đang hỗ trợ thuộc quyền phụ trách, không kèm ghi chú nhạy cảm.</span>
          )}
          <span>Mỗi lần in / lưu PDF đều được ghi nhật ký hệ thống.</span>
        </footer>
      </div>
    </>
  )
}

// ----------------------------- Nội dung theo loại ---------------------

function Metric({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="ui-surface-hover print-avoid-break flex min-h-[92px] flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-card">
      <div>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl leading-none font-semibold tabular-nums">{value}</p>
      </div>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </div>
  )
}

const tableWrap = "overflow-x-auto overscroll-x-contain rounded-lg border border-line print:overflow-visible"
const thClass = "px-4 py-2.5 text-xs font-semibold print:px-2 print:py-1.5"
const tdClass = "px-4 py-2.5 print:px-2 print:py-1.5"

function ReportBody({ report, threshold, todayIso }: { report: ReportResponse; threshold: number; todayIso: string }) {
  switch (report.reportType) {
    case "EMERGENCY_ALERTS": {
      const d = report.data
      const sosCount = d.bySource.STUDENT_SOS ?? 0
      const counselorCount = d.bySource.COUNSELOR_INITIATED ?? 0
      const falseNote = d.falseSosCount > 0 ? ` (trong đó ${d.falseSosCount} bấm nhầm)` : ""
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Sự kiện khẩn cấp trong kỳ"
              value={d.totalEvents}
              note={`${REQUEST_SOURCE_LABEL.STUDENT_SOS} ${sosCount} · ${REQUEST_SOURCE_LABEL.COUNSELOR_INITIATED} ${counselorCount}${falseNote}`}
            />
            <Metric
              label="Cảnh báo ứng dụng đã giao"
              value={d.alerts.delivered}
              note={`Tổng ${d.alerts.totalAlerts} cảnh báo (chờ ${d.alerts.pending}, chặn/hủy ${d.alerts.blocked + d.alerts.cancelled})`}
            />
            <Metric
              label="Cảnh báo gửi lỗi"
              value={<span className={cn(d.alerts.failed > 0 && "text-sos-ink")}>{d.alerts.failed}</span>}
              note="Cần đối chiếu & xử lý gửi lại nếu cần"
            />
            <Metric
              label="Người nhận đã xác nhận"
              value={d.alerts.recipientAcknowledged}
              note={`Có thể hỗ trợ ${d.alerts.canHelp} · Không thể ${d.alerts.cannotHelp}`}
            />
          </div>

          <EmergencyAlertsChart data={d} />

          <Card title={`Sự kiện chưa hoàn tất (${d.openEvents.length})`} className="print-avoid-break">
            {d.openEvents.length === 0 ? (
              <EmptyState title="Mọi sự kiện khẩn cấp đã được tiếp nhận và xử lý hoàn tất." />
            ) : (
              <div className={tableWrap}>
                <table className="w-full min-w-[680px] text-left text-[13px] print:min-w-0 print:text-[11px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low/60">
                      <th scope="col" className={thClass}>Mã sự kiện</th>
                      <th scope="col" className={thClass}>Nguồn</th>
                      <th scope="col" className={thClass}>Thời điểm tạo</th>
                      <th scope="col" className={thClass}>Trạng thái</th>
                      <th scope="col" className={thClass}>Người xử lý</th>
                      <th scope="col" className={cn(thClass, "text-right")}>Cảnh báo lỗi</th>
                      <th scope="col" className={thClass}>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.openEvents.map((r) => {
                      const baseNote =
                        r.status === "OVERDUE"
                          ? "Quá hạn"
                          : r.status === "NEED_RECONTACT"
                            ? "Cần liên hệ lại"
                            : "Chưa tiếp nhận"
                      const alertSuffix = r.failedAlerts > 0 ? ` · Có ${r.failedAlerts} cảnh báo lỗi` : ""
                      return (
                        <tr key={r.requestId}>
                          <td className={tdClass}>
                            <Link href={`/tickets?id=${r.requestId}`} className="font-medium tabular-nums hover:underline" translate="no">
                              {r.requestCode}
                            </Link>
                          </td>
                          <td className={tdClass}>{REQUEST_SOURCE_LABEL[r.source]}</td>
                          <td className={cn(tdClass, "tabular-nums")}>{formatDateTimeSafe(r.createdAt)}</td>
                          <td className={tdClass}>
                            <RequestStatusChip status={r.status} />
                          </td>
                          <td className={tdClass} translate="no">
                            {r.assignedCounselor ?? "Chưa có"}
                          </td>
                          <td className={cn(tdClass, "text-right tabular-nums", r.failedAlerts > 0 && "font-semibold text-sos-ink")}>
                            {r.failedAlerts}
                          </td>
                          <td className={cn(tdClass, r.status === "OVERDUE" && "font-medium text-sos-ink")}>
                            {baseNote}
                            {alertSuffix}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )
    }
    case "SUPPORT_DEMAND": {
      const d = report.data
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Metric
              label="Sinh viên gửi yêu cầu"
              value={d.uniqueStudents}
              note="Số sinh viên duy nhất có yêu cầu/SOS hợp lệ"
            />
            <Metric
              label="Tổng yêu cầu / sự kiện"
              value={d.totalRequests}
              note="Đã loại trừ SOS bấm nhầm và bản ghi đã xóa"
            />
            <Metric
              label="Phiếu khảo sát hoàn tất"
              value={d.completedSurveys}
              note="Chỉ thống kê số phiếu; không suy diễn tỷ lệ bệnh lý"
            />
          </div>

          <SupportDemandChart data={d} threshold={threshold} />

          <Card title="Bảng tổng hợp theo nhóm vấn đề" className="print-avoid-break">
            <div className={tableWrap}>
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-surface-low/60">
                    <th scope="col" className={thClass}>Nhóm vấn đề</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Sinh viên duy nhất</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Số yêu cầu / sự kiện</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.byIssueGroup.map((c) => (
                    <tr key={c.code ?? c.label}>
                      <td className={tdClass}>{c.label}</td>
                      <td className={cn(tdClass, "text-right tabular-nums")}>
                        {c.suppressed ? (
                          <span className="rounded-full bg-surface-low px-2.5 py-0.5 text-xs text-muted-foreground">
                            Gộp (dưới ngưỡng &lt; {threshold})
                          </span>
                        ) : (
                          (c.uniqueStudents ?? "—")
                        )}
                      </td>
                      <td className={cn(tdClass, "text-right tabular-nums font-medium")}>
                        {c.suppressed ? (
                          <span className="text-muted-foreground">Gộp (dưới ngưỡng)</span>
                        ) : (
                          c.value
                        )}
                      </td>
                    </tr>
                  ))}
                  {d.suppressedTotalRequests !== undefined && d.suppressedTotalRequests !== null && (
                    <tr className="bg-surface-low/40 font-medium">
                      <td className={tdClass}>Tổng các nhóm gộp dưới ngưỡng</td>
                      <td className={cn(tdClass, "text-right tabular-nums text-muted-foreground")}>≥ {threshold} SV</td>
                      <td className={cn(tdClass, "text-right tabular-nums")}>{d.suppressedTotalRequests}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )
    }
    case "APPOINTMENTS": {
      const d = report.data
      const completed = d.byStatus.COMPLETED ?? 0
      const pending = d.byStatus.PENDING ?? 0
      const confirmed = d.byStatus.CONFIRMED ?? 0
      const rescheduled = d.byStatus.RESCHEDULE_REQUESTED ?? 0
      const cancelled = d.byStatus.CANCELLED ?? 0
      const noShow = d.byStatus.NO_SHOW ?? 0
      const expired = d.byStatus.EXPIRED ?? 0
      const completedPct = d.totalAppointments > 0 ? Math.round((completed / d.totalAppointments) * 100) : 0
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Tổng lịch hẹn trong kỳ"
              value={d.totalAppointments}
              note="Tổng mọi trạng thái (khớp bảng & biểu đồ)"
            />
            <Metric
              label="Hoàn thành"
              value={completed}
              note={d.totalAppointments > 0 ? `Chiếm ${completedPct}% tổng lịch hẹn` : "Chưa có lịch hẹn trong kỳ"}
            />
            <Metric
              label="Đang chờ & Đổi lịch"
              value={pending + confirmed + rescheduled}
              note={`Chờ ${pending} · Xác nhận ${confirmed} · Đổi lịch ${rescheduled}`}
            />
            <Metric
              label="Hủy · Vắng mặt · Hết hạn"
              value={cancelled + noShow + expired}
              note={`Hủy ${cancelled} · Vắng ${noShow} · Hết hạn ${expired}`}
            />
          </div>

          <AppointmentsCharts data={d} />

          <Card title="Theo chuyên viên thực hiện" className="print-avoid-break">
            {d.byCounselor.length === 0 ? (
              <EmptyState title="Không có lịch hẹn trong kỳ." />
            ) : (
              <div className={tableWrap}>
                <table className="w-full min-w-[780px] text-left text-[13px] print:min-w-0 print:text-[11px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low/60">
                      <th scope="col" className={thClass}>Chuyên viên</th>
                      <th scope="col" className={cn(thClass, "text-right")}>Tổng</th>
                      {APPOINTMENT_STATUS_KEYS.map((k) => (
                        <th key={k} scope="col" className={cn(thClass, "text-right")}>
                          {APPOINTMENT_STATUS_LABEL[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.byCounselor.map((row) => {
                      const rowTotal =
                        row.total ?? APPOINTMENT_STATUS_KEYS.reduce((sum, k) => sum + (row.byStatus[k] ?? 0), 0)
                      return (
                        <tr key={row.counselorId}>
                          <td className={tdClass} translate="no">
                            {row.fullName}
                          </td>
                          <td className={cn(tdClass, "text-right font-semibold tabular-nums")}>{rowTotal}</td>
                          {APPOINTMENT_STATUS_KEYS.map((k) => (
                            <td key={k} className={cn(tdClass, "text-right tabular-nums")}>
                              {row.byStatus[k] ?? 0}
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )
    }
    case "ACTIVE_PROFILES": {
      const d = report.data
      const rows = d.profiles
      const in7DaysIso = todayIso ? toISODate(addDays(fromISODate(todayIso), 7)) : ""
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Hồ sơ đang hỗ trợ"
              value={d.totalActive}
              note="Trạng thái Đang hỗ trợ do bạn phụ trách"
            />
            <Metric
              label="Quá hạn theo dõi"
              value={<span className={cn(d.overdueFollowUps > 0 && "text-sos-ink")}>{d.overdueFollowUps}</span>}
              note="Đã qua ngày theo dõi tiếp theo (xếp đầu bảng)"
            />
            <Metric
              label="Đến hạn trong 7 ngày"
              value={d.dueWithin7Days}
              note="Tính cả hôm nay đến hết 7 ngày tới"
            />
            <Metric
              label="Chưa có phiên tham vấn"
              value={d.withoutSession}
              note="Hồ sơ đang mở chưa có phiên hỗ trợ nào"
            />
          </div>

          <Card title={`Hồ sơ đang theo dõi của bạn (${rows.length})`} className="print-avoid-break">
            {rows.length === 0 ? (
              <EmptyState title="Không có hồ sơ đang theo dõi." />
            ) : (
              <div className={tableWrap}>
                <table className="w-full min-w-[600px] text-left text-[13px] print:min-w-0 print:text-[11px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low/60">
                      <th scope="col" className={thClass}>MSSV</th>
                      <th scope="col" className={thClass}>Sinh viên</th>
                      <th scope="col" className={thClass}>Ngày tiếp nhận</th>
                      <th scope="col" className={thClass}>Hỗ trợ gần nhất</th>
                      <th scope="col" className={thClass}>Theo dõi tiếp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => {
                      const dueSoon =
                        !r.followUpOverdue &&
                        Boolean(r.nextFollowUpDate && r.nextFollowUpDate >= todayIso && r.nextFollowUpDate <= in7DaysIso)
                      return (
                        <tr key={r.profileId}>
                          <td className={cn(tdClass, "tabular-nums")} translate="no">
                            {r.studentCode}
                          </td>
                          <td className={tdClass}>
                            <Link href={`/profiles?id=${r.profileId}`} className="font-medium hover:underline" translate="no">
                              {r.studentName}
                            </Link>
                          </td>
                          <td className={cn(tdClass, "tabular-nums")}>
                            {r.receivedDate ? dateFmt.format(fromISODate(r.receivedDate)) : "—"}
                          </td>
                          <td className={cn(tdClass, "tabular-nums")}>
                            {r.lastSupportAt ? formatDateTimeSafe(r.lastSupportAt) : "Chưa có phiên"}
                          </td>
                          <td className={cn(tdClass, "tabular-nums")}>
                            <span>{r.nextFollowUpDate ? dateFmt.format(fromISODate(r.nextFollowUpDate)) : "Chưa đặt"}</span>
                            {r.followUpOverdue && <Chip className="ml-2 bg-sos-soft text-sos-ink">Quá hạn</Chip>}
                            {dueSoon && (
                              <Chip className="ml-2 bg-amber-50 text-amber-800 ring-1 ring-amber-200">Đến hạn ≤7 ngày</Chip>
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
        </div>
      )
    }
  }
}
