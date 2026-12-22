"use client"

import { useQuery } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Download, RefreshCw, ShieldAlert } from "lucide-react"
import { useMemo } from "react"
import { FCM_ERROR_LABEL, LOG_ACTION_LABEL, LOG_ENTITY_LABEL, USER_ROLE_LABEL } from "@/lib/domain/labels"
import { fullDateTimeFmt, parseApiDate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import { USE_BACKEND } from "@/lib/api/http"
import { systemLogsApi } from "@/lib/api/system-logs"
import { mockAdminApi } from "@/mocks"
import { useAdminReady } from "../admin-providers"
import type { ApiError, FailedAlertView, SystemLogView } from "@/types"
import { Chip } from "../../workspace/panel"
import { buttonClass, Card, controlClass, Field, Notice, PageHeader, ResultCount, selectClass, useSearchParamState } from "@/components/common/ui"

const PAGE_SIZE = 50
const thClass = "px-4 py-2.5"
const tdClass = "px-4 py-3"

function actionGroup(code: string): string {
  const c = code.toUpperCase()
  if (/(LOGIN|LOGOUT|AUTH|PASSWORD|USER|ACCOUNT|REGISTER|TOKEN|ROLE)/.test(c)) return "Tài khoản & Xác thực"
  if (/(SURVEY|REPORT|EXPORT)/.test(c)) return "Khảo sát & Báo cáo"
  if (/(SHIFT|CONFIG|SETTING|SERVICE_HOUR)/.test(c)) return "Lịch trực & Cấu hình"
  return "Khác"
}

function downloadLogsCsv(rows: SystemLogView[]) {
  const header = ["Thời điểm", "Tài khoản", "Vai trò", "Thao tác", "Đối tượng", "Mã", "Kết quả", "IP"]
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  const lines = [
    header.map(escape).join(","),
    ...rows.map((l) =>
      [
        fullDateTimeFmt.format(parseApiDate(l.createdAt)),
        l.username ?? "Hệ thống",
        l.role ? USER_ROLE_LABEL[l.role] : "Hệ thống",
        LOG_ACTION_LABEL[l.action] ?? l.action,
        l.targetEntity ? (LOG_ENTITY_LABEL[l.targetEntity] ?? l.targetEntity) : "Phiên đăng nhập",
        l.targetCode ?? "",
        l.result === "DENIED" ? "Bị từ chối" : "Thành công",
        l.ipAddress ?? "",
      ]
        .map(escape)
        .join(","),
    ),
  ]
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `nhat-ky-he-thong-${toISODate(new Date())}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function LogsView() {
  return (
    <>
      <PageHeader title={USE_BACKEND ? "Nhật ký hệ thống" : "Nhật ký và lỗi gửi"} />
      <div className="space-y-5">
        <AuditLogCard />
        {/* BR-11: Không hiển thị dữ liệu xử lý cảnh báo khẩn cấp giả trên môi trường thật. */}
        {!USE_BACKEND && <FailedAlertsCard />}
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
  const deniedOnly = params.get("result") === "DENIED"
  const fromRaw = params.get("from") ?? ""
  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromRaw) ? fromRaw : ""
  const toRaw = params.get("to") ?? ""
  const to = /^\d{4}-\d{2}-\d{2}$/.test(toRaw) ? toRaw : ""
  const rawPage = Number(params.get("page"))
  const currentPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1

  const logs = useQuery({
    enabled: ready,
    queryKey: ["admin", "logs", { username, action, deniedOnly, from, to, page: currentPage }],
    queryFn: () =>
      systemLogsApi.listPage({
        username: username || undefined,
        action: action || undefined,
        result: deniedOnly ? "DENIED" : undefined,
        from: from || undefined,
        to: to || undefined,
        page: currentPage - 1,
        size: PAGE_SIZE,
      }),
    placeholderData: (prev) => prev,
  })

  const pageData = logs.data
  const rows = pageData?.items ?? []
  const totalElements = pageData?.totalElements ?? 0
  const totalPages = pageData?.totalPages ?? 1

  const backendActions = useQuery({
    enabled: ready,
    queryKey: ["admin", "log-actions"],
    queryFn: systemLogsApi.actions,
    staleTime: 60_000,
  })

  const groupedActionOptions = useMemo(() => {
    const rawKeys =
      USE_BACKEND && backendActions.data && backendActions.data.length > 0
        ? backendActions.data
        : [...new Set([...Object.keys(LOG_ACTION_LABEL), ...(backendActions.data ?? [])])]
    const groups = new Map<string, { value: string; label: string }[]>()
    for (const value of rawKeys) {
      const label = LOG_ACTION_LABEL[value] ?? value
      const g = actionGroup(value)
      const list = groups.get(g) ?? []
      list.push({ value, label })
      groups.set(g, list)
    }
    const order = ["Tài khoản & Xác thực", "Khảo sát & Báo cáo", "Lịch trực & Cấu hình", "Khác"]
    return order
      .filter((g) => groups.has(g))
      .map((g) => ({
        label: g,
        options: groups.get(g)!.sort((a, b) => a.label.localeCompare(b.label, "vi")),
      }))
  }, [backendActions.data])

  const filtered = Boolean(username || action || deniedOnly || from || to)
  const clearAll = () => set({ account: null, action: null, result: null, from: null, to: null, page: null })

  return (
    <Card title="Nhật ký thao tác" titleId="audit-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-pressed={deniedOnly}
          onClick={() => set({ result: deniedOnly ? null : "DENIED", page: null })}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors lg:min-h-9",
            deniedOnly
              ? "border-sos bg-sos-soft text-sos-ink"
              : "border-input bg-card text-foreground hover:bg-surface-low",
          )}
        >
          <ShieldAlert aria-hidden className="size-3.5" />
          Chỉ lượt bị từ chối
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={logs.isFetching}
            onClick={() => void logs.refetch()}
            className={buttonClass.rowQuiet}
          >
            <RefreshCw aria-hidden className={cn("mr-1.5 size-3.5", logs.isFetching && "motion-safe:animate-spin")} />
            Làm mới
          </button>
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => downloadLogsCsv(rows)}
            className={buttonClass.rowQuiet}
          >
            <Download aria-hidden className="mr-1.5 size-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* key: khi URL đổi (vd bấm Xóa bộ lọc) thì ô nhập lấy lại giá trị mới. */}
      <form
        key={`${username}|${action}|${from}|${to}`}
        role="search"
        aria-label="Lọc nhật ký"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          set({
            account: String(f.get("account") ?? "").trim() || null,
            action: String(f.get("action") ?? "") || null,
            from: String(f.get("from") ?? "") || null,
            to: String(f.get("to") ?? "") || null,
            page: null,
          })
        }}
        className="mb-5 grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_160px_160px_auto]"
      >
        <Field id="log-account" label="Tài khoản">
          <input
            id="log-account"
            name="account"
            type="search"
            defaultValue={username}
            autoComplete="off"
            spellCheck={false}
            placeholder="vd: cv101, hệ thống…"
            className={controlClass}
          />
        </Field>
        <Field id="log-action" label="Thao tác">
          <select id="log-action" name="action" defaultValue={action} className={selectClass}>
            <option value="">Tất cả</option>
            {groupedActionOptions.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field id="log-from" label="Từ ngày">
          <input id="log-from" name="from" type="date" defaultValue={from} className={controlClass} />
        </Field>
        <Field id="log-to" label="Đến ngày">
          <input id="log-to" name="to" type="date" defaultValue={to} className={controlClass} />
        </Field>
        <div className="flex gap-2">
          <button type="submit" className={cn(buttonClass.quiet, "flex-1")}>
            Lọc
          </button>
          {filtered && (
            <button type="button" onClick={clearAll} className={buttonClass.quiet}>
              Xóa lọc
            </button>
          )}
        </div>
      </form>

      {logs.isPending ? (
        <div role="status" aria-label="Đang tải nhật ký…" className="h-64 rounded-lg bg-surface-low motion-safe:animate-pulse" />
      ) : logs.isError ? (
        <div className="space-y-3">
          <Notice tone="error">{(logs.error as unknown as ApiError)?.message ?? "Không tải được nhật ký."}</Notice>
          <button type="button" onClick={() => void logs.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg bg-surface-low p-6 text-sm">
          <p className="font-medium">Không có dòng nhật ký nào khớp bộ lọc.</p>
          {filtered && (
            <button type="button" onClick={clearAll} className={cn(buttonClass.rowQuiet, "mt-3")}>
              Xóa bộ lọc
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-lg border border-line">
            {logs.isFetching && <div aria-hidden className="h-0.5 w-full bg-primary/40 motion-safe:animate-pulse" />}

            {/* Mobile card list */}
            <ul className="divide-y divide-line lg:hidden">
              {rows.map((l) => (
                <li key={l.logId} className="space-y-1.5 bg-card p-3.5 text-[13px]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-semibold text-foreground">{LOG_ACTION_LABEL[l.action] ?? l.action}</span>
                    {l.result === "DENIED" ? (
                      <Chip className="bg-sos-soft text-sos-ink">Bị từ chối</Chip>
                    ) : (
                      <Chip className="bg-primary-soft text-accent-foreground">Thành công</Chip>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {fullDateTimeFmt.format(parseApiDate(l.createdAt))}
                  </p>
                  <p className="text-xs text-foreground">
                    <span className="font-medium" translate={l.username ? "no" : undefined}>
                      {l.username ?? "Hệ thống"}
                    </span>
                    {" · "}
                    <span className="text-muted-foreground">{l.role ? USER_ROLE_LABEL[l.role] : "Hệ thống"}</span>
                    {l.ipAddress && <span className="font-mono text-muted-foreground tabular-nums"> · {l.ipAddress}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {l.targetEntity ? (LOG_ENTITY_LABEL[l.targetEntity] ?? l.targetEntity) : "Phiên đăng nhập"}
                    {l.targetCode ? ` · ${l.targetCode}` : ""}
                  </p>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto overscroll-x-contain lg:block">
              <SlidingTableHover>
                <table className="w-full min-w-[780px] border-collapse text-left text-[13px] leading-[18px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-low text-xs font-semibold whitespace-nowrap text-muted-foreground">
                      <th scope="col" className={thClass}>Thời điểm</th>
                      <th scope="col" className={thClass}>Tài khoản</th>
                      <th scope="col" className={thClass}>Vai trò</th>
                      <th scope="col" className={thClass}>Thao tác</th>
                      <th scope="col" className={thClass}>Đối tượng</th>
                      <th scope="col" className={thClass}>Kết quả</th>
                      <th scope="col" className={thClass}>IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((l) => (
                      <tr key={l.logId}>
                        <td className={cn(tdClass, "whitespace-nowrap tabular-nums")}>
                          {fullDateTimeFmt.format(parseApiDate(l.createdAt))}
                        </td>
                        <td className={cn(tdClass, "max-w-44 [overflow-wrap:anywhere]")} translate={l.username ? "no" : undefined}>
                          {l.username ?? <span className="text-muted-foreground">Hệ thống</span>}
                        </td>
                        <td className={cn(tdClass, "whitespace-nowrap text-xs text-muted-foreground")}>
                          {l.role ? USER_ROLE_LABEL[l.role] : "Hệ thống"}
                        </td>
                        <td className={tdClass}>{LOG_ACTION_LABEL[l.action] ?? l.action}</td>
                        <td className={tdClass}>
                          <span>{l.targetEntity ? (LOG_ENTITY_LABEL[l.targetEntity] ?? l.targetEntity) : "Phiên đăng nhập"}</span>
                          {l.targetCode && (
                            <span className="ml-1.5 text-xs text-muted-foreground tabular-nums" translate="no">
                              {l.targetCode}
                            </span>
                          )}
                        </td>
                        <td className={cn(tdClass, "whitespace-nowrap")}>
                          {l.result === "DENIED" ? (
                            <Chip className="bg-sos-soft text-sos-ink">Bị từ chối</Chip>
                          ) : (
                            <Chip className="bg-primary-soft text-accent-foreground">Thành công</Chip>
                          )}
                        </td>
                        <td className={cn(tdClass, "font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums")}>
                          {l.ipAddress ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SlidingTableHover>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <ResultCount count={totalElements} noun="dòng nhật ký" />
              <p className="text-xs text-muted-foreground">Nhật ký không chứa mật khẩu hay nội dung tham vấn.</p>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || logs.isFetching}
                  onClick={() => set({ page: currentPage - 1 <= 1 ? null : String(currentPage - 1) })}
                  className={buttonClass.rowQuiet}
                >
                  <ChevronLeft aria-hidden className="mr-1 size-4" />
                  Trang trước
                </button>
                <span className="px-1 text-xs font-medium text-muted-foreground tabular-nums">
                  Trang {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || logs.isFetching}
                  onClick={() => set({ page: String(currentPage + 1) })}
                  className={buttonClass.rowQuiet}
                >
                  Trang sau
                  <ChevronRight aria-hidden className="ml-1 size-4" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  )
}

// ----------------------------- Cảnh báo gửi lỗi (chỉ chế độ offline mock) ----------------------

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
    <Card title="Cảnh báo gửi lỗi (dữ liệu mẫu offline)" titleId="failed-title">
      {alerts.isPending ? (
        <div role="status" aria-label="Đang tải cảnh báo gửi lỗi…" className="h-40 rounded-lg bg-surface-low motion-safe:animate-pulse" />
      ) : alerts.isError ? (
        <div className="space-y-3">
          <Notice tone="error">Không tải được danh sách cảnh báo gửi lỗi.</Notice>
          <button type="button" onClick={() => void alerts.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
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
                      <td className={cn(tdClass, "sticky right-0 bg-card shadow-card [tr+tr>&]:border-t [tr+tr>&]:border-line")}>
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
