"use client"

import Link from "next/link"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { APPOINTMENT_STATUS_LABEL, REPORT_TYPE_LABEL, REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { dateFmt, fromISODate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { mockCounselorApi, mockRuntimeConfig } from "@/mocks"
import type { ApiError, AppointmentStatus, ReportQuery, ReportResponse, ReportType } from "@/types"
import { buttonClass, Card, controlClass, Field, Notice, PageHeader, selectClass } from "@/components/common/ui"
import { EmptyState, SkeletonRows } from "../panel"
import { RequestStatusChip } from "../status"
import { useCounselorReady } from "../workspace-providers"

const TYPES = Object.keys(REPORT_TYPE_LABEL) as ReportType[]

function defaultQuery(): ReportQuery {
  const today = new Date()
  return {
    reportType: "EMERGENCY_ALERTS",
    periodFrom: toISODate(new Date(today.getFullYear(), today.getMonth(), 1)),
    periodTo: toISODate(today),
  }
}

export function ReportsView() {
  const ready = useCounselorReady()
  const [query, setQuery] = useState<ReportQuery>(defaultQuery)
  const report = useQuery({
    enabled: ready,
    queryKey: ["report", query],
    queryFn: () => mockCounselorApi.report(query),
    retry: false,
  })
  const exportPdf = useMutation({
    mutationFn: () => mockCounselorApi.logExport(query),
    // Trình duyệt mở hộp thoại in: chọn “Lưu thành PDF”. Không tạo liên kết công khai (FR-51).
    onSuccess: () => window.print(),
  })

  return (
    <>
      <PageHeader
        title="Báo cáo"
        actions={
          <button type="button" className={cn(buttonClass.quiet, "print:hidden")} disabled={!report.data || exportPdf.isPending} onClick={() => exportPdf.mutate()}>
            {exportPdf.isPending ? "Đang chuẩn bị…" : "Xuất PDF"}
          </button>
        }
      />

      <div className="space-y-5">
        <Card className="p-4 print:hidden">
          <form
            className="grid grid-cols-1 items-end gap-3.5 md:grid-cols-12"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              setQuery({
                reportType: String(f.get("reportType")) as ReportType,
                periodFrom: String(f.get("periodFrom") ?? ""),
                periodTo: String(f.get("periodTo") ?? ""),
              })
            }}
          >
            <Field id="report-type" label="Loại báo cáo" className="md:col-span-4">
              <select id="report-type" name="reportType" defaultValue={query.reportType} className={selectClass}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {REPORT_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="report-from" label="Từ ngày" className="md:col-span-3">
              <input id="report-from" name="periodFrom" type="date" defaultValue={query.periodFrom} className={controlClass} />
            </Field>
            <Field id="report-to" label="Đến ngày" className="md:col-span-3">
              <input id="report-to" name="periodTo" type="date" defaultValue={query.periodTo} className={controlClass} />
            </Field>
            <button type="submit" className={cn(buttonClass.primary, "md:col-span-2")}>
              Xem báo cáo
            </button>
          </form>
        </Card>

        <div aria-live="polite">
          {report.isError ? (
            <Notice tone="error">{(report.error as unknown as ApiError).message}</Notice>
          ) : !report.data ? (
            <SkeletonRows rows={2} className="h-24 rounded-xl" />
          ) : (
            <ReportBody report={report.data} />
          )}
        </div>

        <footer className="flex flex-wrap gap-x-8 gap-y-2 pb-4 text-xs text-muted-foreground">
          <span>
            {REPORT_TYPE_LABEL[query.reportType]} · Kỳ dữ liệu:{" "}
            <span className="font-medium text-foreground tabular-nums">
              {query.periodFrom && dateFmt.format(fromISODate(query.periodFrom))} – {query.periodTo && dateFmt.format(fromISODate(query.periodTo))}
            </span>
          </span>
          <span>Nhóm dưới {mockRuntimeConfig.config.minAggregationThreshold} sinh viên được gộp lên mức tổng hợp rộng hơn</span>
          <span>Mỗi lần xuất được ghi nhật ký</span>
        </footer>
      </div>
    </>
  )
}

// ----------------------------- Nội dung theo loại ---------------------

function Metric({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="flex min-h-[92px] flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-card">
      <div>
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl leading-none font-semibold tabular-nums">{value}</p>
      </div>
      {note && <p className="mt-2 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  )
}

const tableWrap = "overflow-x-auto overscroll-x-contain rounded-lg border border-line"
const thClass = "px-4 py-2.5 text-xs font-semibold"
const tdClass = "px-4 py-2.5"

function ReportBody({ report }: { report: ReportResponse }) {
  switch (report.reportType) {
    case "EMERGENCY_ALERTS": {
      const d = report.data
      const total = Object.values(d.bySource).reduce((a, b) => a + b, 0)
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Sự kiện trong kỳ"
              value={total}
              note={`${REQUEST_SOURCE_LABEL.STUDENT_SOS} ${d.bySource.STUDENT_SOS} · ${REQUEST_SOURCE_LABEL.COUNSELOR_INITIATED} ${d.bySource.COUNSELOR_INITIATED}`}
            />
            <Metric label="Cảnh báo đã giao" value={d.alertsDelivered} />
            <Metric label="Gửi lỗi" value={<span className={cn(d.alertsFailed > 0 && "text-sos-ink")}>{d.alertsFailed}</span>} />
            <Metric label="Người nhận đã xác nhận" value={d.recipientsAcknowledged} />
          </div>
          <Card title="Sự kiện chưa hoàn tất">
            {d.unacknowledgedOrRecontact.length === 0 ? (
              <EmptyState title="Mọi sự kiện trong kỳ đã kết thúc." />
            ) : (
              <div className={tableWrap}>
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low/60">
                      <th scope="col" className={thClass}>Mã sự kiện</th>
                      <th scope="col" className={thClass}>Nguồn</th>
                      <th scope="col" className={thClass}>Trạng thái</th>
                      <th scope="col" className={thClass}>Người xử lý</th>
                      <th scope="col" className={thClass}>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.unacknowledgedOrRecontact.map((r) => (
                      <tr key={r.requestId}>
                        <td className={tdClass}>
                          <Link href={`/tickets?id=${r.requestId}`} className="font-medium tabular-nums hover:underline" translate="no">
                            {r.requestCode}
                          </Link>
                        </td>
                        <td className={tdClass}>{REQUEST_SOURCE_LABEL[r.source]}</td>
                        <td className={tdClass}>
                          <RequestStatusChip status={r.status} />
                        </td>
                        <td className={tdClass}>{r.assignedTo?.fullName ?? "—"}</td>
                        <td className={cn(tdClass, r.status === "OVERDUE" && "font-medium text-sos-ink")}>
                          {r.status === "OVERDUE"
                            ? "Quá hạn"
                            : !r.acknowledgedAt && r.source === "STUDENT_SOS"
                              ? "Chưa tiếp nhận"
                              : r.alertSummary.failed > 0
                                ? "Có cảnh báo gửi lỗi"
                                : r.status === "NEED_RECONTACT"
                                  ? "Cần liên hệ lại"
                                  : !r.hasStudentCallLog && r.source === "STUDENT_SOS"
                                    ? "Chưa gọi sinh viên"
                                    : "Đang xử lý"}
                        </td>
                      </tr>
                    ))}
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
            <Metric label="Sinh viên gửi yêu cầu" value={d.uniqueStudents} />
            <Metric label="Tổng yêu cầu / sự kiện" value={d.totalRequests} />
            <Metric label="Phiếu khảo sát hoàn tất" value={d.completedSurveys} />
          </div>
          <Card title="Theo nhóm vấn đề">
            <div className={tableWrap}>
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-surface-low/60">
                    <th scope="col" className={thClass}>Nhóm</th>
                    <th scope="col" className={cn(thClass, "text-right")}>Số yêu cầu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.byIssueGroup.map((c) => (
                    <tr key={c.label}>
                      <td className={tdClass}>{c.label}</td>
                      <td className={cn(tdClass, "text-right tabular-nums")}>
                        {c.suppressed ? <span className="text-muted-foreground">Gộp (dưới ngưỡng)</span> : c.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )
    }
    case "APPOINTMENTS": {
      const d = report.data
      const keys = Object.keys(APPOINTMENT_STATUS_LABEL) as AppointmentStatus[]
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {keys.map((k) => (
              <Metric key={k} label={APPOINTMENT_STATUS_LABEL[k]} value={d.byStatus[k]} />
            ))}
          </div>
          <Card title="Theo chuyên viên thực hiện">
            {d.byCounselor.length === 0 ? (
              <EmptyState title="Không có lịch hẹn trong kỳ." />
            ) : (
              <div className={tableWrap}>
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low/60">
                      <th scope="col" className={thClass}>Chuyên viên</th>
                      {keys.map((k) => (
                        <th key={k} scope="col" className={cn(thClass, "text-right")}>
                          {APPOINTMENT_STATUS_LABEL[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {d.byCounselor.map((row) => (
                      <tr key={row.counselorId}>
                        <td className={tdClass}>{row.fullName}</td>
                        {keys.map((k) => (
                          <td key={k} className={cn(tdClass, "text-right tabular-nums")}>
                            {row.byStatus[k]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )
    }
    case "ACTIVE_PROFILES": {
      const rows = report.data.rows
      return (
        <Card title={`Hồ sơ đang theo dõi của bạn (${rows.length})`}>
          {rows.length === 0 ? (
            <EmptyState title="Không có hồ sơ đang theo dõi." />
          ) : (
            <div className={tableWrap}>
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-line bg-surface-low/60">
                    <th scope="col" className={thClass}>MSSV</th>
                    <th scope="col" className={thClass}>Sinh viên</th>
                    <th scope="col" className={thClass}>Hỗ trợ gần nhất</th>
                    <th scope="col" className={thClass}>Theo dõi tiếp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.profileId}>
                      <td className={cn(tdClass, "tabular-nums")} translate="no">{r.studentCode}</td>
                      <td className={tdClass}>
                        <Link href={`/profiles?id=${r.profileId}`} className="font-medium hover:underline" translate="no">
                          {r.studentName}
                        </Link>
                      </td>
                      <td className={cn(tdClass, "tabular-nums")}>{r.lastSupportAt ? dateFmt.format(new Date(r.lastSupportAt)) : "—"}</td>
                      <td className={cn(tdClass, "tabular-nums")}>{r.nextFollowUpDate ? dateFmt.format(fromISODate(r.nextFollowUpDate)) : "Chưa đặt"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )
    }
  }
}
