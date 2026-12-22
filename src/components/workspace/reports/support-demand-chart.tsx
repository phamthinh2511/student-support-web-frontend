"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { SupportDemandReport } from "@/types"
import { Card } from "@/components/common/ui"
import { EmptyState } from "../panel"

interface TooltipPayloadItem {
  value?: number | string
  payload?: { label?: string; uniqueStudents?: number | null }
}

function DemandTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: readonly TooltipPayloadItem[]
}) {
  if (!active || !payload?.length) return null
  const item = payload[0]
  const label = item?.payload?.label ?? ""
  const requests = Number(item?.value ?? 0)
  const uniq = item?.payload?.uniqueStudents
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-float">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        Số yêu cầu / sự kiện: <span className="font-semibold text-foreground">{requests}</span>
      </p>
      {uniq !== undefined && uniq !== null && (
        <p className="tabular-nums text-muted-foreground">
          Sinh viên duy nhất: <span className="font-semibold text-foreground">{uniq}</span>
        </p>
      )}
    </div>
  )
}

export function SupportDemandChart({
  data,
  threshold,
}: {
  data: SupportDemandReport
  threshold: number
}) {
  const visibleRows = data.byIssueGroup
    .filter((c) => !c.suppressed && (c.value ?? 0) > 0)
    .map((c) => ({
      label: c.label,
      value: c.value ?? 0,
      uniqueStudents: c.uniqueStudents ?? null,
    }))

  const suppressedCount = data.byIssueGroup.filter((c) => c.suppressed).length

  return (
    <Card title="Biểu đồ phân bố nhóm vấn đề đủ ngưỡng hiển thị" className="print-avoid-break">
      {data.totalRequests === 0 ? (
        <EmptyState title="Chưa có yêu cầu hỗ trợ hoặc sự kiện nào trong khoảng thời gian đã chọn." />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          title={`Tất cả các nhóm có phát sinh đều dưới ngưỡng ẩn danh (< ${threshold} sinh viên duy nhất) nên được gộp để bảo vệ quyền riêng tư.`}
        />
      ) : (
        <div className="space-y-3">
          <div
            role="img"
            aria-label={`Biểu đồ phân bố nhu cầu hỗ trợ theo ${visibleRows.length} nhóm vấn đề đủ ngưỡng ẩn danh.`}
            className="h-[240px] w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={visibleRows}
                layout="vertical"
                margin={{ top: 6, right: 20, left: 4, bottom: 6 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#d5e7e0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#4a5568" }} />
                <YAxis type="category" dataKey="label" width={124} tick={{ fontSize: 12, fill: "#121c2c" }} />
                <Tooltip content={<DemandTooltip />} cursor={{ fill: "rgb(0 103 102 / 0.06)" }} />
                <Bar
                  dataKey="value"
                  name="Số yêu cầu"
                  fill="#006766"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={32}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="sr-only">
            <caption>Bảng phân bố nhóm vấn đề đủ ngưỡng hiển thị</caption>
            <thead>
              <tr>
                <th scope="col">Nhóm vấn đề</th>
                <th scope="col">Số yêu cầu</th>
                <th scope="col">Sinh viên duy nhất</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{row.value}</td>
                  <td>{row.uniqueStudents ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {suppressedCount > 0 && (
            <p className="text-xs text-muted-foreground">
              {suppressedCount} nhóm dưới ngưỡng ({`< ${threshold}`} sinh viên duy nhất) không hiển thị cột riêng trên biểu đồ để tránh suy luận danh tính.
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
