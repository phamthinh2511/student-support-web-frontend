"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { APPOINTMENT_STATUS_LABEL } from "@/lib/domain/labels"
import type { AppointmentStatus, AppointmentsReport } from "@/types"
import { Card } from "@/components/common/ui"
import { EmptyState } from "../panel"

const STATUS_ORDER: AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
  "RESCHEDULE_REQUESTED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "EXPIRED",
]

export const APPOINTMENT_STATUS_COLOR: Record<AppointmentStatus, string> = {
  PENDING: "#d97706",
  CONFIRMED: "#1960a3",
  RESCHEDULE_REQUESTED: "#7c3aed",
  COMPLETED: "#006766",
  CANCELLED: "#64748b",
  NO_SHOW: "#b51822",
  EXPIRED: "#94a3b8",
}

interface TooltipItem {
  name?: string
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

interface CustomTooltipProps {
  active?: boolean
  payload?: readonly TooltipItem[]
  label?: string | number
}

function StatusTooltip({
  active,
  payload,
  total,
}: CustomTooltipProps & { total: number }) {
  if (!active || !payload?.length) return null
  const first = payload[0]
  const count = Number(first?.value ?? 0)
  const statusLabel = String(first?.payload?.label ?? "")
  const pct = total > 0 ? Math.round((count / total) * 1000) / 10 : 0
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-foreground">{statusLabel}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        Số lịch hẹn: <span className="font-semibold text-foreground">{count}</span> ({pct}%)
      </p>
    </div>
  )
}

function MonthlyTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const rowTotal = Number(payload[0]?.payload?.total ?? 0)
  const fullLabel = String(payload[0]?.payload?.label ?? label ?? "")
  const nonZero = payload.filter((item) => Number(item.value ?? 0) > 0)
  return (
    <div className="min-w-[180px] rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-foreground">
        {fullLabel} · Tổng: <span className="tabular-nums">{rowTotal}</span>
      </p>
      {nonZero.length === 0 ? (
        <p className="mt-1 text-muted-foreground">Không có lịch hẹn trong tháng</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {nonZero.map((item) => (
            <li key={String(item.dataKey)} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2.5 rounded-xs" style={{ backgroundColor: item.color }} />
                {item.name}
              </span>
              <span className="font-semibold tabular-nums text-foreground">{item.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function AppointmentsCharts({ data }: { data: AppointmentsReport }) {
  if (data.totalAppointments === 0) {
    return (
      <Card title="Biểu đồ thống kê lịch hẹn" className="print-avoid-break">
        <EmptyState title="Không có lịch hẹn nào trong khoảng thời gian đã chọn." />
      </Card>
    )
  }

  const statusData = STATUS_ORDER.map((status) => ({
    status,
    label: APPOINTMENT_STATUS_LABEL[status],
    count: data.byStatus[status] ?? 0,
  }))

  const monthlyData = (data.byMonth ?? []).map((bucket) => {
    const [yearStr = "", monthStr = ""] = bucket.month.split("-")
    const shortLabel = yearStr.length === 4 && monthStr ? `${monthStr}/${yearStr.slice(2)}` : bucket.label
    return {
      month: bucket.month,
      label: bucket.label,
      shortLabel,
      total: bucket.total,
      ...bucket.byStatus,
    }
  })
  const useCompactAxis = monthlyData.length > 6

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <Card title="Biểu đồ số lịch hẹn theo trạng thái" className="print-avoid-break">
        <div className="h-[310px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusData} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="label"
                interval={0}
                tick={{ fontSize: 11, fill: "#3e4948" }}
                angle={-15}
                textAnchor="end"
                height={56}
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#3e4948" }} width={36} />
              <Tooltip content={<StatusTooltip total={data.totalAppointments} />} cursor={{ fill: "rgb(0 103 102 / 0.06)" }} />
              <Bar dataKey="count" name="Số lịch hẹn" radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                {statusData.map((entry) => (
                  <Cell key={entry.status} fill={APPOINTMENT_STATUS_COLOR[entry.status]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Biểu đồ phân bố lịch hẹn theo tháng và trạng thái" className="print-avoid-break">
        {monthlyData.length === 0 ? (
          <EmptyState title="Chưa có dữ liệu phân bố theo tháng." />
        ) : (
          <div className="h-[310px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 10, right: 16, left: 0, bottom: useCompactAxis ? 16 : 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey={useCompactAxis ? "shortLabel" : "label"}
                  interval={monthlyData.length > 18 ? 1 : 0}
                  angle={useCompactAxis ? -30 : 0}
                  textAnchor={useCompactAxis ? "end" : "middle"}
                  height={useCompactAxis ? 46 : 30}
                  tick={{ fontSize: 11, fill: "#3e4948" }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#3e4948" }} width={36} />
                <Tooltip content={<MonthlyTooltip />} cursor={{ fill: "rgb(0 103 102 / 0.06)" }} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                {STATUS_ORDER.map((status) => (
                  <Bar
                    key={status}
                    dataKey={status}
                    name={APPOINTMENT_STATUS_LABEL[status]}
                    stackId="status"
                    fill={APPOINTMENT_STATUS_COLOR[status]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  )
}
