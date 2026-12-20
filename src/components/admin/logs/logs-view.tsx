"use client"

import { useQuery } from "@tanstack/react-query"
import { FCM_ERROR_LABEL, LOG_ACTION_LABEL, LOG_ENTITY_LABEL } from "@/lib/domain/labels"
import { fullDateTimeFmt, parseApiDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import { systemLogsApi } from "@/lib/api/system-logs"
import { mockAdminApi } from "@/mocks"
import { useAdminReady } from "../admin-providers"
import type { FailedAlertView } from "@/types"
import { Chip } from "../../workspace/panel"
import { buttonClass, Card, controlClass, Field, Notice, PageHeader, ResultCount, selectClass, useSearchParamState } from "@/components/common/ui"

const LIMIT = 50

const thClass = "px-4 py-2.5"
const tdClass = "px-4 py-3"

export function LogsView() {
  return (
    <>
      <PageHeader title="Nhật ký và lỗi gửi" />
      <div className="space-y-5">
        <AuditLogCard />
        <FailedAlertsCard />
      </div>
    </>
  )
}

// ----------------------------- Nhật ký thao tác ----------------------

function AuditLogCard() {
  const ready = useAdminReady()
  const { params, set } = useSearchParamState()
  const username = params.get("account") ?? ""
  const action = params.get("action") ?? ""
  const fromRaw = params.get("from") ?? ""
  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromRaw) ? fromRaw : ""

  const logs = useQuery({
    enabled: ready,
    queryKey: ["admin", "logs", { username, action, from }],
    queryFn: () => systemLogsApi.list({ username: username || undefined, action: action || undefined, from: from || undefined }),
    placeholderData: (prev) => prev,
  })
  const rows = logs.data ?? []
  // Bộ lọc thao tác: nhãn có sẵn + mã thực tế BE đã ghi (mã chưa có nhãn hiện nguyên văn).
  const backendActions = useQuery({ enabled: ready, queryKey: ["admin", "log-actions"], queryFn: systemLogsApi.actions, staleTime: 60_000 })
  const actionOptions = [...new Set([...Object.keys(LOG_ACTION_LABEL), ...(backendActions.data ?? [])])]
    .map((value) => ({ value, label: LOG_ACTION_LABEL[value] ?? value }))
    .sort((a, b) => a.label.localeCompare(b.label, "vi"))
  const filtered = !!(username || action || from)

  return (
    <Card title="Nhật ký thao tác" titleId="audit-title">
      {/* key: khi URL đổi (vd bấm Xóa bộ lọc) thì ô nhập lấy lại giá trị mới. */}
      <form
        key={`${username}|${action}|${from}`}
        role="search"
        aria-label="Lọc nhật ký"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          set({
            account: String(f.get("account") ?? "").trim() || null,
            action: String(f.get("action") ?? "") || null,
            from: String(f.get("from") ?? "") || null,
          })
        }}
        className="mb-5 grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_180px_auto]"
      >
        <Field id="log-account" label="Tài khoản">
          <input
            id="log-account"
            name="account"
            type="search"
            defaultValue={username}
            autoComplete="off"
            spellCheck={false}
            placeholder="vd: cv101…"
            className={controlClass}
          />
        </Field>
        <Field id="log-action" label="Thao tác">
          <select id="log-action" name="action" defaultValue={action} className={selectClass}>
            <option value="">Tất cả</option>
            {actionOptions.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="log-from" label="Từ ngày">
          <input id="log-from" name="from" type="date" defaultValue={from} className={controlClass} />
        </Field>
        <div className="flex gap-2">
          <button type="submit" className={cn(buttonClass.quiet, "flex-1")}>
            Lọc
          </button>
          {filtered && (
            <button type="button" onClick={() => set({ account: null, action: null, from: null })} className={buttonClass.quiet}>
              Xóa lọc
            </button>
          )}
        </div>
      </form>

      {logs.isPending ? (
        <div role="status" aria-label="Đang tải nhật ký…" className="h-64 rounded-lg bg-surface-low" />
      ) : logs.isError ? (
        <Notice tone="error">Không tải được nhật ký. Tải lại trang để thử lại.</Notice>
      ) : rows.length === 0 ? (
        <div className="rounded-lg bg-surface-low p-6 text-sm">
          <p className="font-medium">Không có dòng nhật ký nào khớp bộ lọc.</p>
          {filtered && (
            <button type="button" onClick={() => set({ account: null, action: null, from: null })} className="mt-2 text-[13px] font-medium text-primary hover:underline">
              Xóa bộ lọc
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="relative overflow-x-auto overscroll-x-contain rounded-lg border border-line">
            <SlidingTableHover>
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-line bg-surface-low text-xs font-semibold whitespace-nowrap text-muted-foreground">
                  <th scope="col" className={thClass}>Thời điểm</th>
                  <th scope="col" className={thClass}>Tài khoản</th>
                  <th scope="col" className={thClass}>Thao tác</th>
                  <th scope="col" className={thClass}>Đối tượng</th>
                  <th scope="col" className={thClass}>Mã</th>
                </tr>
              </thead>
              <tbody className={cn("divide-y divide-line", logs.isFetching && "opacity-70")}>
                {rows.slice(0, LIMIT).map((l) => (
                  <tr key={l.logId}>
                    <td className={cn(tdClass, "whitespace-nowrap tabular-nums")}>{fullDateTimeFmt.format(parseApiDate(l.createdAt))}</td>
                    <td className={cn(tdClass, "max-w-48 [overflow-wrap:anywhere]")} translate={l.username ? "no" : undefined}>
                      {l.username ?? <span className="text-muted-foreground">Hệ thống</span>}
                    </td>
                    <td className={tdClass}>
                      {LOG_ACTION_LABEL[l.action] ?? l.action}
                      {/* FR-50/NFR-03: thao tác bị chặn vẫn được ghi; đánh dấu ngay cạnh tên thao tác. */}
                      {l.result === "DENIED" && <Chip className="ml-2 bg-sos-soft text-sos-ink">Bị từ chối</Chip>}
                    </td>
                    <td className={tdClass}>{l.targetEntity ? (LOG_ENTITY_LABEL[l.targetEntity] ?? l.targetEntity) : "Phiên đăng nhập"}</td>
                    <td className={cn(tdClass, "max-w-56 [overflow-wrap:anywhere] tabular-nums")} translate="no">
                      {l.targetCode ?? <span className="text-muted-foreground">Không có</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </SlidingTableHover>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <ResultCount count={rows.length} noun={rows.length > LIMIT ? `dòng, hiển thị ${LIMIT} dòng mới nhất` : "dòng"} />
            <p className="text-xs text-muted-foreground">Nhật ký không chứa mật khẩu hay nội dung tham vấn.</p>
          </div>
        </>
      )}
    </Card>
  )
}

// ----------------------------- Cảnh báo gửi lỗi ----------------------

function reasonOf(a: FailedAlertView) {
  if (a.deliveryStatus === "BLOCKED") return "Sinh viên đã thu hồi quyền chia sẻ, hệ thống chặn gửi"
  if (a.deliveryStatus === "CANCELLED") return "Hủy khi đang chờ gửi do sinh viên thu hồi quyền"
  return (a.errorCode && FCM_ERROR_LABEL[a.errorCode]) ?? a.errorCode ?? "Gửi lỗi, chưa rõ nguyên nhân"
}

function HandlingChip({ a }: { a: FailedAlertView }) {
  if (a.deliveryStatus !== "FAILED") return <Chip>Không gửi lại</Chip>
  if (a.calledAfterFailure) return <Chip className="bg-primary-soft text-accent-foreground">Đã chuyển gọi điện</Chip>
  return <Chip className="bg-sos-soft text-sos-ink">Chờ chuyên viên</Chip>
}

const recipientRole = (a: FailedAlertView) =>
  a.recipientType === "SCHOOL_FOCAL_POINT" ? "Đầu mối trường" : a.contactPriority === 1 ? "Liên hệ chính" : "Liên hệ phụ"

function FailedAlertsCard() {
  const ready = useAdminReady()
  const alerts = useQuery({ enabled: ready, queryKey: ["admin", "failed-alerts"], queryFn: mockAdminApi.listFailedAlerts })
  const rows = alerts.data ?? []
  const waiting = rows.filter((a) => a.deliveryStatus === "FAILED" && !a.calledAfterFailure).length

  return (
    <Card title="Cảnh báo gửi lỗi" titleId="failed-title">
      {alerts.isPending ? (
        <div role="status" aria-label="Đang tải cảnh báo gửi lỗi…" className="h-40 rounded-lg bg-surface-low" />
      ) : alerts.isError ? (
        <Notice tone="error">Không tải được danh sách cảnh báo gửi lỗi. Tải lại trang để thử lại.</Notice>
      ) : rows.length === 0 ? (
        <p className="rounded-lg bg-surface-low p-6 text-sm font-medium">Không có cảnh báo nào gửi lỗi.</p>
      ) : (
        <>
          {waiting > 0 && (
            <p className="mb-3 text-[13px] text-sos-ink">
              <span className="font-semibold tabular-nums">{waiting}</span> cảnh báo gửi lỗi chưa có cuộc gọi thay thế tới người nhận.
            </p>
          )}
          <div className="relative overflow-x-auto overscroll-x-contain rounded-lg border border-line">
            <SlidingTableHover>
            <table className="w-full min-w-[760px] border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-line bg-surface-low text-xs font-semibold whitespace-nowrap text-muted-foreground">
                  <th scope="col" className={thClass}>Thời điểm</th>
                  <th scope="col" className={thClass}>Sự kiện</th>
                  <th scope="col" className={thClass}>Người nhận</th>
                  <th scope="col" className={thClass}>Lý do</th>
                  <th scope="col" className={cn(thClass, "sticky right-0 bg-surface-low")}>Xử lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((a) => (
                  <tr key={a.alertId} className="group">
                    <td className={cn(tdClass, "whitespace-nowrap tabular-nums")}>{fullDateTimeFmt.format(parseApiDate(a.createdAt))}</td>
                    <td className={cn(tdClass, "whitespace-nowrap tabular-nums")} translate="no">
                      {a.requestCode}
                    </td>
                    <td className={cn(tdClass, "min-w-40")}>
                      <span className="font-medium">{a.recipientName}</span>
                      <span className="block text-xs text-muted-foreground">{recipientRole(a)}</span>
                    </td>
                    <td className={cn(tdClass, "min-w-56 max-w-72")}>{reasonOf(a)}</td>
                    {/* Cột xử lý ghim bên phải để luôn thấy trạng thái trên màn hình hẹp. */}
                    <td className={cn(tdClass, "sticky right-0 bg-card shadow-[-8px_0_8px_-8px_rgb(45_55_72/0.15)] group-hover:bg-[color-mix(in_srgb,var(--primary)_5.5%,var(--card))] [tr+tr>&]:border-t [tr+tr>&]:border-line")}>
                      <HandlingChip a={a} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </SlidingTableHover>
          </div>
        </>
      )}
    </Card>
  )
}
