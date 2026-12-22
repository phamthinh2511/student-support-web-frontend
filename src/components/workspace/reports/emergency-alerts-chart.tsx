"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { DELIVERY_STATUS_LABEL, REQUEST_STATUS_LABEL } from "@/lib/domain/labels"
import type { DeliveryStatus, EmergencyAlertsReport, RequestStatus } from "@/types"
import { Card } from "@/components/common/ui"
import { EmptyState } from "../panel"

const REQUEST_STATUS_ORDER: RequestStatus[] = [
  "PENDING",
  "OVERDUE",
  "NEED_RECONTACT",
  "ACKNOWLEDGED",
  "IN_PROGRESS",
  "CLOSED",
]

const REQUEST_STATUS_COLOR: Record<RequestStatus, string> = {
  PENDING: "#b45309",
  OVERDUE: "#b51822",
  NEED_RECONTACT: "#0c4a6e",
  ACKNOWLEDGED: "#006766",
  IN_PROGRESS: "#0e7490",
  CLOSED: "#475569",
}

const DELIVERY_ORDER: { key: DeliveryStatus; field: keyof EmergencyAlertsReport["alerts"]; color: string }[] = [
  { key: "DELIVERED", field: "delivered", color: "#006766" },
  { key: "FAILED", field: "failed", color: "#b51822" },
  { key: "PENDING", field: "pending", color: "#b45309" },
  { key: "CANCELLED", field: "cancelled", color: "#64748b" },
  { key: "BLOCKED", field: "blocked", color: "#475569" },
]

interface TooltipPayloadItem {
  value?: number | string
  payload?: { label?: string }
}

function CountTooltip({
  active,
  payload,
  total,
  unitLabel,
}: {
  active?: boolean
  payload?: readonly TooltipPayloadItem[]
  total: number
  unitLabel: string
}) {
  if (!active || !payload?.length) return null
  const first = payload[0]
  const count = Number(first?.value ?? 0)
  const label = first?.payload?.label ?? ""
  const pct = total > 0 ? Math.round((count / total) * 1000) / 10 : 0
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {unitLabel}: <span className="font-semibold text-foreground">{count}</span> ({pct}%)
      </p>
    </div>
  )
}

export function EmergencyAlertsChart({ data }: { data: EmergencyAlertsReport }) {
  const statusRows = REQUEST_STATUS_ORDER.map((status) => ({
    key: status,
    label: REQUEST_STATUS_LABEL[status],
    count: data.byStatus[status] ?? 0,
    color: REQUEST_STATUS_COLOR[status],
  }))

  const deliveryRows = DELIVERY_ORDER.map((item) => ({
    key: item.key,
    label: DELIVERY_STATUS_LABEL[item.key],
    count: data.alerts[item.field] ?? 0,
    color: item.color,
  }))

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 print:grid-cols-1">
      <Card title="Sự kiện khẩn cấp theo trạng thái" className="print-avoid-break">
        {data.totalEvents === 0 ? (
          <EmptyState title="Không có sự kiện khẩn cấp nào trong khoảng thời gian đã chọn." />
        ) : (
          <>
            <div
              role="img"
              aria-label={`Biểu đồ sự kiện khẩn cấp theo trạng thái, tổng ${data.totalEvents} sự kiện.`}
              className="h-[240px] w-full min-w-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusRows} layout="vertical" margin={{ top: 6, right: 20, left: 4, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5e7e0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#4a5568" }} />
                  <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 12, fill: "#121c2c" }} />
                  <Tooltip
                    content={<CountTooltip total={data.totalEvents} unitLabel="Số sự kiện" />}
                    cursor={{ fill: "rgb(0 103 102 / 0.06)" }}
                  />
                  <Bar dataKey="count" name="Số sự kiện" radius={[0, 6, 6, 0]} maxBarSize={28} isAnimationActive={false}>
                    {statusRows.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>Bảng số liệu sự kiện khẩn cấp theo trạng thái</caption>
              <thead>
                <tr>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Số sự kiện</th>
                </tr>
              </thead>
              <tbody>
                {statusRows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      <Card title="Trạng thái giao cảnh báo ứng dụng" className="print-avoid-break">
        {data.alerts.totalAlerts === 0 ? (
          <EmptyState title="Chưa có cảnh báo nào được gửi qua ứng dụng trong kỳ." />
        ) : (
          <div className="space-y-3">
            <div
              role="img"
              aria-label={`Biểu đồ trạng thái giao cảnh báo ứng dụng, tổng ${data.alerts.totalAlerts} cảnh báo.`}
              className="h-[240px] w-full min-w-0"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deliveryRows} layout="vertical" margin={{ top: 6, right: 20, left: 4, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5e7e0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#4a5568" }} />
                  <YAxis type="category" dataKey="label" width={124} tick={{ fontSize: 12, fill: "#121c2c" }} />
                  <Tooltip
                    content={<CountTooltip total={data.alerts.totalAlerts} unitLabel="Số cảnh báo" />}
                    cursor={{ fill: "rgb(0 103 102 / 0.06)" }}
                  />
                  <Bar dataKey="count" name="Số cảnh báo" radius={[0, 6, 6, 0]} maxBarSize={28} isAnimationActive={false}>
                    {deliveryRows.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>Bảng số liệu trạng thái giao cảnh báo ứng dụng</caption>
              <thead>
                <tr>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Số cảnh báo</th>
                </tr>
              </thead>
              <tbody>
                {deliveryRows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-muted-foreground tabular-nums">
              Phản hồi người nhận: Đã xác nhận{" "}
              <span className="font-semibold text-foreground">{data.alerts.recipientAcknowledged}</span> · Có thể hỗ trợ{" "}
              <span className="font-semibold text-foreground">{data.alerts.canHelp}</span> · Không thể hỗ trợ{" "}
              <span className="font-semibold text-foreground">{data.alerts.cannotHelp}</span>
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
