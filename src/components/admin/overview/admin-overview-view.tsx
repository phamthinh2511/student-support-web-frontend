"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ArrowRight, CalendarClock, ClipboardList, ShieldAlert, UsersRound } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { adminConfigApi, ADMIN_CONFIG_QUERY_KEY } from "@/lib/api/admin-config"
import { ADMIN_SHIFTS_QUERY_KEY, adminShiftsApi } from "@/lib/api/admin-shifts"
import { adminUsersApi } from "@/lib/api/admin-users"
import { surveysApi } from "@/lib/api/surveys"
import { systemLogsApi } from "@/lib/api/system-logs"
import { addDays, fromISODate, mondayOf, toISODate, vnParts } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ApiError, ServiceHour } from "@/types"
import { buttonClass, Card, Notice, PageHeader } from "@/components/common/ui"
import { useAdminReady } from "../admin-providers"

const dayOfWeek = (d: Date) => (((vnParts(d).weekday + 6) % 7) + 1) as ServiceHour["dayOfWeek"]

export function AdminOverviewView() {
  const ready = useAdminReady()
  const [todayISO, setTodayISO] = useState("")
  useEffect(() => {
    setTodayISO(toISODate(new Date()))
  }, [])
  const monday = useMemo(() => (todayISO ? mondayOf(fromISODate(todayISO)) : null), [todayISO])
  const days = useMemo(() => (monday ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : []), [monday])
  const from = days[0] ? toISODate(days[0]) : ""
  const to = days[6] ? toISODate(days[6]) : ""

  const stats = useQuery({
    enabled: ready,
    queryKey: ["admin", "users", "stats"],
    queryFn: () => adminUsersApi.stats(),
  })

  const shifts = useQuery({
    enabled: ready && Boolean(from),
    queryKey: [...ADMIN_SHIFTS_QUERY_KEY, from],
    queryFn: () => adminShiftsApi.listShifts(from, to),
  })

  const config = useQuery({
    enabled: ready,
    queryKey: ADMIN_CONFIG_QUERY_KEY,
    queryFn: () => adminConfigApi.getConfig(),
  })

  const surveys = useQuery({
    enabled: ready,
    queryKey: ["surveys", "list"],
    queryFn: surveysApi.listAll,
  })

  const deniedLogs = useQuery({
    enabled: ready,
    queryKey: ["admin", "logs", "denied-summary"],
    queryFn: () => systemLogsApi.listPage({ result: "DENIED", page: 0, size: 5 }),
  })

  const pendingAccounts = stats.data?.totalByStatus.PENDING ?? 0
  const totalAccounts = stats.data?.total ?? 0

  const shiftAlerts = useMemo(() => {
    const openDays = new Map((config.data?.serviceHours ?? []).map((h) => [h.dayOfWeek, h]))
    const list = shifts.data ?? []
    const byDay = new Map<string, number>()
    let inactive = 0
    for (const s of list) {
      byDay.set(s.shiftDate, (byDay.get(s.shiftDate) ?? 0) + 1)
      if (s.primaryInactive || s.backupInactive) inactive += 1
    }
    const uncoveredDays = config.data
      ? days.filter((d) => {
          const iso = toISODate(d)
          return iso >= todayISO && openDays.has(dayOfWeek(d)) && !(byDay.get(iso) ?? 0)
        }).length
      : 0
    return { uncoveredDays, inactive, totalShifts: list.length }
  }, [config.data, shifts.data, days, todayISO])

  const surveyStats = useMemo(() => {
    const list = surveys.data ?? []
    const awaitingActivation = list.filter((s) => s.isApproved && !s.isActiveVersion).length
    const active = list.find((s) => s.isActiveVersion) ?? null
    return { awaitingActivation, active }
  }, [surveys.data])

  const deniedCount = deniedLogs.data?.totalElements ?? 0

  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan vận hành" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewCard
          icon={UsersRound}
          label="Tài khoản chờ kích hoạt"
          value={stats.data ? String(pendingAccounts) : "—"}
          hint={stats.data ? `Tổng ${totalAccounts} tài khoản trong hệ thống` : undefined}
          tone={pendingAccounts > 0 ? "attention" : "normal"}
          loading={stats.isPending}
          error={stats.isError ? ((stats.error as unknown as ApiError)?.message ?? "Không tải được thống kê.") : null}
          onRetry={() => void stats.refetch()}
          href="/admin/accounts?status=PENDING"
          cta="Xử lý tài khoản"
        />

        <OverviewCard
          icon={CalendarClock}
          label="Ca trực SOS tuần này"
          value={shifts.data && config.data ? String(shiftAlerts.uncoveredDays + shiftAlerts.inactive) : "—"}
          hint={
            shifts.data && config.data
              ? `${shiftAlerts.uncoveredDays} ngày thiếu ca · ${shiftAlerts.inactive} ca cần đổi người`
              : undefined
          }
          tone={shiftAlerts.uncoveredDays > 0 || shiftAlerts.inactive > 0 ? "alert" : "normal"}
          loading={shifts.isPending || config.isPending}
          error={
            shifts.isError || config.isError
              ? "Không tải được lịch trực tuần này."
              : null
          }
          onRetry={() => {
            void shifts.refetch()
            void config.refetch()
          }}
          href="/admin/shifts"
          cta="Quản lý lịch trực"
        />

        <OverviewCard
          icon={ClipboardList}
          label="Khảo sát chờ kích hoạt"
          value={surveys.data ? String(surveyStats.awaitingActivation) : "—"}
          hint={
            surveys.data
              ? surveyStats.active
                ? `Đang phát hành: ${surveyStats.active.title} (${surveyStats.active.version})`
                : "Chưa có bộ khảo sát nào phát hành"
              : undefined
          }
          tone={surveyStats.awaitingActivation > 0 || !surveyStats.active ? "attention" : "normal"}
          loading={surveys.isPending}
          error={surveys.isError ? "Không tải được danh sách khảo sát." : null}
          onRetry={() => void surveys.refetch()}
          href="/admin/surveys?cstatus=APPROVED"
          cta="Mở bộ khảo sát"
        />

        <OverviewCard
          icon={ShieldAlert}
          label="Lượt truy cập bị từ chối"
          value={deniedLogs.data ? String(deniedCount) : "—"}
          hint="Ghi nhận trong nhật ký kiểm toán hệ thống"
          tone={deniedCount > 0 ? "alert" : "normal"}
          loading={deniedLogs.isPending}
          error={deniedLogs.isError ? "Không tải được nhật ký hệ thống." : null}
          onRetry={() => void deniedLogs.refetch()}
          href="/admin/logs?result=DENIED"
          cta="Xem nhật ký"
        />
      </div>

      <Card title="Thao tác nhanh">
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/accounts" className={buttonClass.primary}>
            Quản lý tài khoản
          </Link>
          <Link href="/admin/shifts" className={buttonClass.quiet}>
            Xếp ca trực tuần này
          </Link>
          <Link href="/admin/settings" className={buttonClass.quiet}>
            Chỉnh cấu hình SLA
          </Link>
          <Link href="/admin/reports" className={buttonClass.quiet}>
            Xem báo cáo thống kê
          </Link>
        </div>
      </Card>
    </div>
  )
}

function OverviewCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  loading,
  error,
  onRetry,
  href,
  cta,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  label: string
  value: string
  hint?: string
  tone: "normal" | "attention" | "alert"
  loading: boolean
  error: string | null
  onRetry: () => void
  href: string
  cta: string
}) {
  return (
    <Card className="flex flex-col justify-between gap-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <Icon
            aria-hidden
            className={cn(
              "size-4 shrink-0",
              tone === "alert" ? "text-sos" : tone === "attention" ? "text-amber-700" : "text-primary",
            )}
          />
        </div>
        {loading ? (
          <div className="space-y-2">
            <div className="h-8 w-16 rounded bg-surface-container motion-safe:animate-pulse" />
            <div className="h-3.5 w-36 rounded bg-surface-low motion-safe:animate-pulse" />
          </div>
        ) : error ? (
          <div className="space-y-2">
            <Notice tone="error">{error}</Notice>
            <button type="button" onClick={onRetry} className={buttonClass.rowQuiet}>
              Thử lại
            </button>
          </div>
        ) : (
          <>
            <p
              className={cn(
                "text-3xl leading-none font-bold tabular-nums",
                tone === "alert" ? "text-sos-ink" : tone === "attention" ? "text-amber-800" : "text-foreground",
              )}
            >
              {value}
            </p>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </>
        )}
      </div>

      <Link href={href} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
        {cta}
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </Card>
  )
}
