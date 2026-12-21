"use client"

import { Tabs } from "@base-ui/react/tabs"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarDays, Copy, Phone, Search, X } from "lucide-react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { dateTimeFmt, parseApiDate, parseApiTime, slotLabel, timeFmt, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import {
  COUNSELOR_APPOINTMENTS_QUERY_KEY,
  COUNSELOR_SCHEDULE_QUERY_KEY,
  counselorAppointmentsApi,
  type CounselorAppointmentRow,
} from "@/lib/api/appointments"
import { COUNSELOR_PROFILES_QUERY_KEY } from "@/lib/api/support-profiles"
import type { ApiError } from "@/types"
import {
  buttonClass,
  Card,
  ConfirmDialog,
  controlClass,
  describedBy,
  Field,
  Notice,
  PageHeader,
  PendingLabel,
  ResultCount,
  useSearchParamState,
} from "@/components/common/ui"
import { Chip, SkeletonRows } from "../panel"
import { AppointmentStatusChip } from "../status"
import { useCounselorReady } from "../workspace-providers"

type Row = CounselorAppointmentRow
type ApptTab = "action" | "upcoming" | "history"

type Pending =
  | { kind: "reject"; appt: Row }
  | { kind: "cancel-reschedule"; appt: Row }
  | { kind: "no-show"; appt: Row }
  | null

const th = "px-3 py-2.5 text-xs font-semibold whitespace-nowrap"
const td = "px-3 py-3"
const actionLinkClass = "inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-semibold text-primary hover:bg-primary-soft/50 hover:underline"

export function AppointmentsView() {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const { params, set } = useSearchParamState()
  const list = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY,
    queryFn: () => counselorAppointmentsApi.list(),
  })

  const [pending, setPending] = useState<Pending>(null)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [search, setSearch] = useState("")
  const [mountNow] = useState(() => Date.now())
  const refNow = list.dataUpdatedAt || mountNow
  const highlightRef = useRef<HTMLTableRowElement | null>(null)

  const highlightId = Number(params.get("highlight") ?? params.get("focus") ?? 0)
  const rawTab = params.get("tab")
  const explicitTab: ApptTab | null =
    rawTab === "action" || rawTab === "upcoming" || rawTab === "history" ? rawTab : null

  const act = useMutation<
    unknown,
    ApiError,
    { apptId: number; run: () => Promise<unknown>; done: string; inDialog?: boolean }
  >({
    mutationFn: ({ run }) => run(),
    onMutate: ({ apptId }) => {
      setPendingId(apptId)
    },
    onSuccess: (_, { done }) => {
      toast.success(done)
      setPending(null)
      void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
    },
    onError: (err, vars) => {
      if (!vars.inDialog) {
        toast.error(err.message || "Không thực hiện được thao tác.")
        setPending(null)
      }
      if (!err.fieldErrors && (err.code === "VALIDATION_ERROR" || err.code === "VERSION_CONFLICT")) {
        void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
        void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      }
    },
    onSettled: () => {
      setPendingId(null)
    },
  })

  function openDialog(next: Pending) {
    act.reset()
    setPending(next)
  }

  const allRows = useMemo(() => list.data ?? [], [list.data])
  const today = toISODate(new Date())
  const day = (a: Row) => toISODate(parseApiDate(a.startTime))

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allRows
    return allRows.filter(
      (a) => a.student.fullName.toLowerCase().includes(q) || a.student.studentCode.toLowerCase().includes(q),
    )
  }, [allRows, search])

  const waiting = rows.filter((a) => a.status === "PENDING" || a.status === "RESCHEDULE_REQUESTED")
  const todays = rows.filter((a) => day(a) === today && ["CONFIRMED", "COMPLETED", "NO_SHOW"].includes(a.status))
  const upcoming = rows.filter((a) => day(a) > today && a.status === "CONFIRMED")
  const needsNote = rows.filter((a) => a.needsSessionNote && day(a) < today)
  const recentCompleted = rows
    .filter((a) => a.status === "COMPLETED" && !a.needsSessionNote && day(a) < today)
    .sort((a, b) => b.startTime.localeCompare(a.startTime))
  const recontact = rows.filter((a) => a.status === "NO_SHOW" && !a.recontacted)
  const expired = rows.filter((a) => a.status === "EXPIRED").sort((a, b) => b.startTime.localeCompare(a.startTime))
  const cancelled = rows.filter((a) => a.status === "CANCELLED" && day(a) >= today)

  const actionCount = waiting.length + needsNote.length + recontact.length
  const upcomingCount = todays.length + upcoming.length
  const historyCount = recentCompleted.length + expired.length + cancelled.length

  const tabForHighlight: ApptTab | null = useMemo(() => {
    if (!(highlightId > 0)) return null
    if (
      allRows.some(
        (a) =>
          a.appointmentId === highlightId &&
          (a.status === "PENDING" ||
            a.status === "RESCHEDULE_REQUESTED" ||
            (a.needsSessionNote && day(a) < today) ||
            (a.status === "NO_SHOW" && !a.recontacted)),
      )
    ) {
      return "action"
    }
    if (
      allRows.some(
        (a) =>
          a.appointmentId === highlightId &&
          ((day(a) === today && ["CONFIRMED", "COMPLETED", "NO_SHOW"].includes(a.status)) ||
            (day(a) > today && a.status === "CONFIRMED")),
      )
    ) {
      return "upcoming"
    }
    if (allRows.some((a) => a.appointmentId === highlightId)) return "history"
    return null
  }, [allRows, highlightId, today])

  const activeTab: ApptTab = explicitTab ?? tabForHighlight ?? (actionCount > 0 ? "action" : "upcoming")

  useEffect(() => {
    if (highlightId > 0 && highlightRef.current) {
      highlightRef.current.scrollIntoView({ block: "center", behavior: "smooth" })
    }
  }, [highlightId, activeTab, list.data])

  const rowHighlightClass = (id: number) =>
    id === highlightId ? "bg-primary-soft/45 ring-2 ring-inset ring-primary/50" : undefined

  const renderName = (a: Row) => (
    <span className="inline-flex flex-wrap items-center gap-1.5" translate="no">
      <Link
        href={`/profiles?q=${encodeURIComponent(a.student.studentCode)}`}
        className="font-medium text-foreground hover:text-primary hover:underline"
      >
        {a.student.fullName}
      </Link>
      {a.isSubstituteForMe && <Chip className="bg-secondary-soft text-secondary-ink">Hỗ trợ thay {a.counselor.fullName}</Chip>}
    </span>
  )

  const renderWaitingAction = (a: Row) => {
    const pastStart = parseApiTime(a.startTime) <= refNow
    if (pastStart) {
      return <span className="text-xs text-muted-foreground">Đã quá giờ — bấm Làm mới</span>
    }
    const busy = pendingId === a.appointmentId
    if (a.status === "PENDING") {
      return (
        <span className="inline-flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass.rowPrimary}
            disabled={busy}
            aria-label={`Xác nhận lịch hẹn của ${a.student.fullName}`}
            onClick={() =>
              act.mutate({
                apptId: a.appointmentId,
                run: () => counselorAppointmentsApi.confirm(a.appointmentId),
                done: `Đã xác nhận lịch với ${a.student.fullName}.`,
              })
            }
          >
            <PendingLabel pending={busy} idle="Xác nhận" busy="Đang lưu…" />
          </button>
          <button
            type="button"
            className={buttonClass.rowQuiet}
            disabled={busy}
            aria-label={`Từ chối lịch hẹn của ${a.student.fullName}`}
            onClick={() => openDialog({ kind: "reject", appt: a })}
          >
            Từ chối
          </button>
        </span>
      )
    }
    return (
      <span className="inline-flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass.rowPrimary}
          disabled={busy}
          aria-label={`Giữ lịch cũ của ${a.student.fullName}`}
          onClick={() =>
            act.mutate({
              apptId: a.appointmentId,
              run: () => counselorAppointmentsApi.keep(a.appointmentId),
              done: `Đã giữ lịch cũ với ${a.student.fullName}.`,
            })
          }
        >
          <PendingLabel pending={busy} idle="Giữ lịch cũ" busy="Đang lưu…" />
        </button>
        <button
          type="button"
          className={buttonClass.rowQuiet}
          disabled={busy}
          aria-label={`Hủy để đặt lại lịch của ${a.student.fullName}`}
          onClick={() => openDialog({ kind: "cancel-reschedule", appt: a })}
        >
          Hủy để đặt lại
        </button>
      </span>
    )
  }

  const renderTodayAction = (a: Row) =>
    a.status === "CONFIRMED" ? (
      <span className="inline-flex flex-wrap gap-2">
        <Link
          href={`/appointments/${a.appointmentId}/session`}
          aria-label={`Ghi kết quả buổi hẹn của ${a.student.fullName}`}
          className={buttonClass.rowPrimary}
        >
          Ghi kết quả
        </Link>
        <button
          type="button"
          className={buttonClass.rowQuiet}
          aria-label={`Đánh dấu vắng mặt ${a.student.fullName}`}
          onClick={() => openDialog({ kind: "no-show", appt: a })}
        >
          Vắng mặt
        </button>
      </span>
    ) : a.status === "COMPLETED" ? (
      <Link
        href={`/appointments/${a.appointmentId}/session`}
        aria-label={`${a.sessionId ? "Xem phiên" : "Ghi phiên"} tham vấn của ${a.student.fullName}`}
        className={actionLinkClass}
      >
        {a.sessionId ? "Xem phiên" : "Ghi phiên"}
      </Link>
    ) : null

  return (
    <>
      <PageHeader
        title="Lịch hẹn"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/schedule" className={buttonClass.quiet}>
              <CalendarDays aria-hidden className="size-4" />
              Xem lịch tuần
            </Link>
            <button
              type="button"
              onClick={() => void list.refetch()}
              disabled={!ready || list.isFetching}
              className={buttonClass.quiet}
            >
              Làm mới
            </button>
          </div>
        }
      />

      {list.isError && !list.data ? (
        <Notice tone="error">{(list.error as unknown as ApiError)?.message ?? "Không thể tải danh sách lịch hẹn."}</Notice>
      ) : !list.data ? (
        <SkeletonRows rows={3} className="h-36 rounded-xl" />
      ) : (
        <Card className="space-y-5 p-4 sm:p-5">
          {/* Thanh chuyển 3 tab + ô tìm kiếm */}
          <div className="flex flex-col gap-3 border-b border-line pb-4 lg:flex-row lg:items-center lg:justify-between">
            <Tabs.Root
              value={activeTab}
              onValueChange={(next) => {
                if (next === "action" || next === "upcoming" || next === "history") {
                  set({ tab: next, highlight: null })
                }
              }}
            >
              <Tabs.List
                aria-label="Nhóm lịch hẹn"
                className="relative isolate inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface-low p-1"
              >
                <Tabs.Indicator
                  renderBeforeHydration
                  className="ui-tabs-indicator pointer-events-none z-0 rounded-md bg-card shadow-card"
                />
                <Tabs.Tab
                  value="action"
                  className="relative z-10 inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
                >
                  Cần xử lý
                  <TabCount value={actionCount} tone="amber" />
                </Tabs.Tab>
                <Tabs.Tab
                  value="upcoming"
                  className="relative z-10 inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
                >
                  Hôm nay &amp; Sắp tới
                  <TabCount value={upcomingCount} tone="primary" />
                </Tabs.Tab>
                <Tabs.Tab
                  value="history"
                  className="relative z-10 inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
                >
                  Lịch sử
                  <TabCount value={historyCount} tone="neutral" />
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.Root>

            <div className="relative w-full lg:w-72">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                aria-label="Tìm lịch hẹn theo tên sinh viên hoặc MSSV"
                placeholder="Tìm tên sinh viên hoặc MSSV…"
                onChange={(e) => setSearch(e.target.value)}
                className={cn(controlClass, "h-10 pr-9 pl-9 text-xs")}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground before:absolute before:-inset-1.5 hover:bg-surface-low hover:text-foreground"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {search.trim() && (
            <div className="flex flex-wrap items-center gap-3">
              <ResultCount count={rows.length} noun="lịch hẹn khớp" />
              {((activeTab === "action" && actionCount === 0) ||
                (activeTab === "upcoming" && upcomingCount === 0) ||
                (activeTab === "history" && historyCount === 0)) &&
                rows.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Kết quả nằm ở tab khác:{" "}
                    {actionCount > 0 && activeTab !== "action" && (
                      <button type="button" onClick={() => set({ tab: "action" })} className="font-semibold text-primary hover:underline">
                        Cần xử lý ({actionCount})
                      </button>
                    )}{" "}
                    {upcomingCount > 0 && activeTab !== "upcoming" && (
                      <button type="button" onClick={() => set({ tab: "upcoming" })} className="font-semibold text-primary hover:underline">
                        Hôm nay &amp; Sắp tới ({upcomingCount})
                      </button>
                    )}{" "}
                    {historyCount > 0 && activeTab !== "history" && (
                      <button type="button" onClick={() => set({ tab: "history" })} className="font-semibold text-primary hover:underline">
                        Lịch sử ({historyCount})
                      </button>
                    )}
                  </p>
                )}
            </div>
          )}

          {/* Tab 1: Cần xử lý */}
          {activeTab === "action" && (
            <div className="space-y-6">
              <Section title="Chờ xác nhận" count={waiting.length} tone="amber">
                {waiting.length === 0 ? (
                  <InlineEmpty text="Không có lịch nào chờ xác nhận." />
                ) : (
                  <Table
                    head={["Sinh viên", "Thời gian", "Lý do / đề nghị", "Gửi lúc", ""]}
                    mobile={waiting.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="text-sm font-medium">{renderName(a)}</div>
                          <span className="text-xs font-medium text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                        </div>
                        <div className="mt-1.5 text-[13px] break-words text-muted-foreground">
                          {a.status === "RESCHEDULE_REQUESTED" ? (
                            <>
                              <AppointmentStatusChip status={a.status} /> {a.rescheduleNote}
                            </>
                          ) : (
                            a.reason || "Sinh viên đặt suất trống"
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">Gửi lúc {dateTimeFmt.format(parseApiDate(a.createdAt))}</p>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2.5">{renderWaitingAction(a)}</div>
                      </MobileCard>
                    ))}
                  >
                    {waiting.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={cn(td, "break-words text-muted-foreground")}>
                          {a.status === "RESCHEDULE_REQUESTED" ? (
                            <>
                              <AppointmentStatusChip status={a.status} /> {a.rescheduleNote}
                            </>
                          ) : (
                            a.reason || "Sinh viên đặt suất trống"
                          )}
                        </td>
                        <td className={cn(td, "whitespace-nowrap text-muted-foreground tabular-nums")}>{dateTimeFmt.format(parseApiDate(a.createdAt))}</td>
                        <td className={cn(td, "text-right whitespace-nowrap")}>{renderWaitingAction(a)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>

              <Section title="Chưa ghi phiên" count={needsNote.length} tone="primary" divided>
                {needsNote.length === 0 ? (
                  <InlineEmpty text="Tất cả buổi tham vấn đã qua đều đã ghi phiên." />
                ) : (
                  <Table
                    head={["Sinh viên", "Buổi đã diễn ra", "Trạng thái", ""]}
                    mobile={needsNote.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-medium">{renderName(a)}</div>
                          <AppointmentStatusChip status={a.status} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</p>
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2.5">
                          {a.status === "CONFIRMED" ? (
                            renderTodayAction(a)
                          ) : (
                            <Link href={`/appointments/${a.appointmentId}/session`} className={buttonClass.rowPrimary}>
                              Ghi phiên
                            </Link>
                          )}
                        </div>
                      </MobileCard>
                    ))}
                  >
                    {needsNote.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={td}>
                          <AppointmentStatusChip status={a.status} />
                        </td>
                        <td className={cn(td, "text-right whitespace-nowrap")}>
                          {a.status === "CONFIRMED" ? (
                            renderTodayAction(a)
                          ) : (
                            <Link href={`/appointments/${a.appointmentId}/session`} className={buttonClass.rowPrimary}>
                              Ghi phiên
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>

              <Section
                title="Cần liên hệ lại"
                subtitle="Vắng hẹn không tạo sự kiện khẩn cấp — chủ động gọi lại xác nhận tình trạng sinh viên."
                count={recontact.length}
                tone="amber"
                divided
              >
                {recontact.length === 0 ? (
                  <InlineEmpty text="Không có sinh viên vắng hẹn cần gọi lại." />
                ) : (
                  <Table
                    head={["Sinh viên", "MSSV", "Lịch bị vắng", ""]}
                    mobile={recontact.map((a) => {
                      const busy = pendingId === a.appointmentId
                      return (
                        <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-medium">{renderName(a)}</div>
                            <span className="text-xs text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                            MSSV {a.student.studentCode}
                            {a.student.phoneNumber ? ` · ${a.student.phoneNumber}` : ""}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2.5">
                            {a.student.phoneNumber && (
                              <a
                                href={`tel:${a.student.phoneNumber}`}
                                aria-label={`Gọi sinh viên ${a.student.fullName} (${a.student.phoneNumber})`}
                                className={buttonClass.rowQuiet}
                              >
                                <Phone aria-hidden className="mr-1.5 size-3.5" />
                                Gọi SV
                              </a>
                            )}
                            <button
                              type="button"
                              className={buttonClass.rowQuiet}
                              disabled={busy}
                              aria-label={`Đã liên hệ lại ${a.student.fullName}`}
                              onClick={() =>
                                act.mutate({
                                  apptId: a.appointmentId,
                                  run: () => counselorAppointmentsApi.markRecontacted(a.appointmentId),
                                  done: `Đã ghi nhận liên hệ lại ${a.student.fullName}.`,
                                })
                              }
                            >
                              <PendingLabel pending={busy} idle="Đã liên hệ lại" busy="Đang lưu…" />
                            </button>
                          </div>
                        </MobileCard>
                      )
                    })}
                  >
                    {recontact.map((a) => {
                      const busy = pendingId === a.appointmentId
                      return (
                        <tr
                          key={a.appointmentId}
                          ref={a.appointmentId === highlightId ? highlightRef : undefined}
                          className={rowHighlightClass(a.appointmentId)}
                        >
                          <td className={td}>{renderName(a)}</td>
                          <td className={cn(td, "whitespace-nowrap text-muted-foreground tabular-nums")} translate="no">
                            <div>{a.student.studentCode}</div>
                            {a.student.phoneNumber && (
                              <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-foreground">
                                <a href={`tel:${a.student.phoneNumber}`} className="hover:text-primary hover:underline">
                                  {a.student.phoneNumber}
                                </a>
                                <button
                                  type="button"
                                  aria-label={`Sao chép số điện thoại ${a.student.phoneNumber}`}
                                  onClick={() => {
                                    void navigator.clipboard.writeText(a.student.phoneNumber!)
                                    toast.success("Đã sao chép số điện thoại.")
                                  }}
                                  className="rounded p-0.5 text-muted-foreground hover:bg-surface-low hover:text-foreground"
                                >
                                  <Copy aria-hidden className="size-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                          <td className={cn(td, "text-right whitespace-nowrap")}>
                            <button
                              type="button"
                              className={buttonClass.rowQuiet}
                              disabled={busy}
                              aria-label={`Đã liên hệ lại ${a.student.fullName}`}
                              onClick={() =>
                                act.mutate({
                                  apptId: a.appointmentId,
                                  run: () => counselorAppointmentsApi.markRecontacted(a.appointmentId),
                                  done: `Đã ghi nhận liên hệ lại ${a.student.fullName}.`,
                                })
                              }
                            >
                              <PendingLabel pending={busy} idle="Đã liên hệ lại" busy="Đang lưu…" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </Table>
                )}
              </Section>
            </div>
          )}

          {/* Tab 2: Hôm nay & Sắp tới */}
          {activeTab === "upcoming" && (
            <div className="space-y-6">
              <Section title="Hôm nay" count={todays.length} tone="primary">
                {todays.length === 0 ? (
                  <InlineEmpty text="Hôm nay không có lịch hẹn." href="/schedule" linkLabel="Mở thêm khung giờ" />
                ) : (
                  <Table
                    head={["Giờ", "Sinh viên", "Địa điểm", "Trạng thái", ""]}
                    mobile={todays.map((a) => {
                      const action = renderTodayAction(a)
                      return (
                        <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold tabular-nums">{timeFmt.format(parseApiDate(a.startTime))}</span>
                            <AppointmentStatusChip status={a.status} />
                          </div>
                          <div className="mt-1 text-sm font-medium">{renderName(a)}</div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{a.location || "Phòng tham vấn"}</p>
                          {action && <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-2.5">{action}</div>}
                        </MobileCard>
                      )
                    })}
                  >
                    {todays.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={cn(td, "font-medium tabular-nums")}>{timeFmt.format(parseApiDate(a.startTime))}</td>
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "text-muted-foreground")}>{a.location || "Phòng tham vấn"}</td>
                        <td className={td}>
                          <AppointmentStatusChip status={a.status} />
                        </td>
                        <td className={cn(td, "text-right whitespace-nowrap")}>{renderTodayAction(a)}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>

              <Section title="Sắp tới" count={upcoming.length} tone="primary" divided>
                {upcoming.length === 0 ? (
                  <InlineEmpty text="Chưa có lịch hẹn đã xác nhận trong những ngày tới." />
                ) : (
                  <Table
                    head={["Thời gian", "Sinh viên", "Địa điểm", "Trạng thái"]}
                    mobile={upcoming.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                          <AppointmentStatusChip status={a.status} />
                        </div>
                        <div className="mt-1 text-sm font-medium">{renderName(a)}</div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{a.location || "Phòng tham vấn"}</p>
                      </MobileCard>
                    ))}
                  >
                    {upcoming.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "text-muted-foreground")}>{a.location || "Phòng tham vấn"}</td>
                        <td className={td}>
                          <AppointmentStatusChip status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>
            </div>
          )}

          {/* Tab 3: Lịch sử */}
          {activeTab === "history" && (
            <div className="space-y-6">
              <Section title="Đã hoàn thành gần đây" count={recentCompleted.length} tone="neutral">
                {recentCompleted.length === 0 ? (
                  <InlineEmpty text="Chưa có lịch hẹn đã hoàn thành gần đây." />
                ) : (
                  <Table
                    head={["Thời gian", "Sinh viên", "Địa điểm", ""]}
                    mobile={recentCompleted.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                          <Link href={`/appointments/${a.appointmentId}/session`} className={actionLinkClass}>
                            {a.sessionId ? "Xem phiên" : "Ghi phiên"}
                          </Link>
                        </div>
                        <div className="mt-1 text-sm font-medium">{renderName(a)}</div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{a.location || "Phòng tham vấn"}</p>
                      </MobileCard>
                    ))}
                  >
                    {recentCompleted.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "text-muted-foreground")}>{a.location || "Phòng tham vấn"}</td>
                        <td className={cn(td, "text-right")}>
                          <Link href={`/appointments/${a.appointmentId}/session`} className={actionLinkClass}>
                            {a.sessionId ? "Xem phiên" : "Ghi phiên"}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>

              <Section title="Hết hạn xác nhận" count={expired.length} tone="neutral" divided>
                {expired.length === 0 ? (
                  <InlineEmpty text="Không có lịch hẹn hết hạn xác nhận." />
                ) : (
                  <Table
                    head={["Thời gian", "Sinh viên", "Địa điểm", "Trạng thái"]}
                    mobile={expired.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                          <AppointmentStatusChip status={a.status} />
                        </div>
                        <div className="mt-1 text-sm font-medium">{renderName(a)}</div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{a.location || "Phòng tham vấn"}</p>
                      </MobileCard>
                    ))}
                  >
                    {expired.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={td}>{renderName(a)}</td>
                        <td className={cn(td, "text-muted-foreground")}>{a.location || "Phòng tham vấn"}</td>
                        <td className={td}>
                          <AppointmentStatusChip status={a.status} />
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>

              <Section title="Đã hủy gần đây" count={cancelled.length} tone="neutral" divided>
                {cancelled.length === 0 ? (
                  <InlineEmpty text="Không có lịch hẹn bị hủy gần đây." />
                ) : (
                  <Table
                    head={["Thời gian", "Sinh viên", "Người hủy", "Lý do"]}
                    mobile={cancelled.map((a) => (
                      <MobileCard key={a.appointmentId} highlight={a.appointmentId === highlightId}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums">{slotLabel(a.startTime)}</span>
                          <span className="text-xs text-muted-foreground">{a.cancelledByRole === "STUDENT" ? "Sinh viên hủy" : "Chuyên viên hủy"}</span>
                        </div>
                        <div className="mt-1 text-sm font-medium">{renderName(a)}</div>
                        {a.cancelledReason && <p className="mt-1 text-xs break-words text-muted-foreground">{a.cancelledReason}</p>}
                      </MobileCard>
                    ))}
                  >
                    {cancelled.map((a) => (
                      <tr
                        key={a.appointmentId}
                        ref={a.appointmentId === highlightId ? highlightRef : undefined}
                        className={rowHighlightClass(a.appointmentId)}
                      >
                        <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                        <td className={td}>{renderName(a)}</td>
                        <td className={td}>{a.cancelledByRole === "STUDENT" ? "Sinh viên" : "Chuyên viên"}</td>
                        <td className={cn(td, "text-muted-foreground")}>{a.cancelledReason}</td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Section>
            </div>
          )}
        </Card>
      )}

      {pending?.kind === "no-show" && (
        <ConfirmDialog
          open
          title="Đánh dấu vắng mặt?"
          description={`${pending.appt.student.fullName} sẽ vào danh sách cần liên hệ lại. Vắng hẹn không tạo sự kiện khẩn cấp.`}
          confirmLabel="Vắng mặt"
          pending={act.isPending}
          onConfirm={() =>
            act.mutate({
              apptId: pending.appt.appointmentId,
              run: () => counselorAppointmentsApi.markNoShow(pending.appt.appointmentId),
              done: `Đã ghi nhận ${pending.appt.student.fullName} vắng mặt.`,
            })
          }
          onClose={() => {
            setPending(null)
            act.reset()
          }}
        />
      )}
      {(pending?.kind === "reject" || pending?.kind === "cancel-reschedule") && (
        <ReasonDialog
          appt={pending.appt}
          title={pending.kind === "reject" ? "Từ chối lịch hẹn" : "Hủy để sinh viên đặt lại"}
          pending={act.isPending}
          error={act.error}
          onConfirm={(reason) =>
            act.mutate({
              apptId: pending.appt.appointmentId,
              run: () => counselorAppointmentsApi.reject(pending.appt.appointmentId, reason),
              done: `Đã hủy lịch với ${pending.appt.student.fullName}; suất được mở lại.`,
              inDialog: true,
            })
          }
          onClose={() => {
            setPending(null)
            act.reset()
          }}
        />
      )}
    </>
  )
}

function TabCount({ value, tone }: { value: number; tone: "amber" | "primary" | "neutral" }) {
  return (
    <span
      className={cn(
        "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
        tone === "amber" && value > 0
          ? "bg-amber-100 text-amber-800"
          : tone === "primary" && value > 0
            ? "bg-primary-soft text-accent-foreground"
            : "bg-slate-200/80 text-slate-600",
      )}
    >
      {value}
    </span>
  )
}

function Section({
  title,
  subtitle,
  count,
  tone,
  divided,
  children,
}: {
  title: string
  subtitle?: string
  count: number
  tone: "amber" | "primary" | "neutral"
  divided?: boolean
  children: React.ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn(divided && "border-t border-line pt-5")}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 id={id} className="text-[15px] font-semibold text-foreground">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <TabCount value={count} tone={tone} />
      </div>
      {children}
    </section>
  )
}

function InlineEmpty({ text, href, linkLabel }: { text: string; href?: string; linkLabel?: string }) {
  return (
    <p className="rounded-lg bg-surface-low/60 px-3.5 py-2.5 text-xs text-muted-foreground">
      {text}{" "}
      {href && linkLabel && (
        <Link href={href} className="font-semibold text-primary hover:underline">
          {linkLabel}
        </Link>
      )}
    </p>
  )
}

function MobileCard({ highlight, children }: { highlight?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-lg border border-line bg-card p-3.5", highlight && "border-primary bg-primary-soft/35 ring-1 ring-primary/40")}>
      {children}
    </div>
  )
}

function Table({ head, mobile, children }: { head: string[]; mobile?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      {mobile && <div className="space-y-2.5 lg:hidden">{mobile}</div>}
      <div className={cn("overflow-x-auto overscroll-x-contain", mobile && "hidden lg:block")}>
        <SlidingTableHover>
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface-low/70 text-muted-foreground">
                {head.map((h, i) => (
                  <th key={i} scope="col" className={th}>
                    {h || <span className="sr-only">Thao tác</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">{children}</tbody>
          </table>
        </SlidingTableHover>
      </div>
    </>
  )
}

function ReasonDialog({
  appt,
  title,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  appt: Row
  title: string
  pending: boolean
  error: ApiError | null
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState("")
  const err = error?.fieldErrors?.reason?.[0]
  return (
    <ConfirmDialog
      open
      title={title}
      description={`${appt.student.fullName} · ${slotLabel(appt.startTime)}. Sinh viên nhận thông báo kèm lý do.`}
      confirmLabel="Xác nhận hủy"
      tone="danger"
      pending={pending}
      onConfirm={() => onConfirm(reason)}
      onClose={onClose}
    >
      <Field id="cancel-reason" label="Lý do" error={err}>
        <textarea
          {...describedBy("cancel-reason", err)}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: trùng lịch công tác, đề xuất chọn suất khác…"
          autoFocus
          className={cn(controlClass, "h-auto min-h-24 py-2.5")}
        />
      </Field>
      {error && !err && (
        <p role="alert" className="mt-2 text-xs font-medium text-sos-ink">
          {error.message}
        </p>
      )}
    </ConfirmDialog>
  )
}
