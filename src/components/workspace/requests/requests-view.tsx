"use client"

import Link from "next/link"
import { Tabs } from "@base-ui/react/tabs"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarPlus, CheckCircle2, Hand, Info, Phone, RefreshCw, UserCheck } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { UserAvatar } from "@/components/common/user-avatar"
import {
  COUNSELOR_APPOINTMENTS_QUERY_KEY,
  COUNSELOR_SCHEDULE_QUERY_KEY,
  counselorAppointmentsApi,
  type AvailabilitySlotDto,
} from "@/lib/api/appointments"
import {
  COUNSELOR_REQUESTS_QUERY_KEY,
  supportRequestsApi,
  type CounselorSupportRequestDto,
} from "@/lib/api/support-requests"
import { COUNSELOR_PROFILES_QUERY_KEY, supportProfilesApi } from "@/lib/api/support-profiles"
import { ISSUE_GROUP_LABEL } from "@/lib/domain/labels"
import { dateFmt, fullDateTimeFmt, hhmm, parseApiDate, slotLabel } from "@/lib/format"
import { foldVietnamese } from "@/lib/text"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import { selectCounselorId, useAuthStore, useTicketQueueStore } from "@/stores"
import type { ApiError, IssueGroup } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, Field, Notice, PageHeader, ResultCount, selectClass, useSearchParamState } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "../panel"
import { RequestStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

type RequestTab = "pending" | "mine" | "assigned" | "closed" | "all"

const ISSUE_GROUPS: IssueGroup[] = ["ACADEMIC", "RELATIONSHIP", "FINANCIAL", "OTHER"]

const PRIMARY_TABS: {
  value: Exclude<RequestTab, "all">
  label: string
  match: (r: CounselorSupportRequestDto, me: number | null) => boolean
}[] = [
  { value: "pending", label: "Chờ tiếp nhận", match: (r) => r.status === "PENDING" && r.assignedTo === null },
  { value: "mine", label: "Của tôi", match: (r, me) => me !== null && r.assignedTo?.counselorId === me && r.status !== "CLOSED" },
  { value: "assigned", label: "Đang xử lý", match: (r) => r.status !== "PENDING" && r.status !== "CLOSED" },
  { value: "closed", label: "Đã kết thúc", match: (r) => r.status === "CLOSED" },
]

export function RequestsView() {
  const ready = useCounselorReady()
  const me = useAuthStore(selectCounselorId)
  const { params, set } = useSearchParamState()
  const detailRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const rawTab = params.get("tab")
  const showAll = rawTab === "all"
  const activeTab: Exclude<RequestTab, "all"> =
    PRIMARY_TABS.find((t) => t.value === rawTab)?.value ?? "pending"
  const tab: RequestTab = showAll ? "all" : activeTab

  const issueParam = params.get("issueGroup")
  const issueGroupFilter = ISSUE_GROUPS.find((g) => g === issueParam) ?? ""
  const q = params.get("q") ?? ""

  const [searchInput, setSearchInput] = useState(q)
  useEffect(() => {
    setSearchInput(q)
  }, [q])
  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const list = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_REQUESTS_QUERY_KEY,
    queryFn: () => supportRequestsApi.list(),
    staleTime: 15_000,
  })

  const allRows = list.data ?? []
  const pendingCount = allRows.filter((r) => r.status === "PENDING" && r.assignedTo === null).length

  const needle = foldVietnamese(q.trim())
  const tabMatch = showAll
    ? () => true
    : PRIMARY_TABS.find((t) => t.value === activeTab)!.match
  const rows = allRows.filter((r) => {
    if (!tabMatch(r, me)) return false
    if (issueGroupFilter && r.issueGroup !== issueGroupFilter) return false
    if (!needle) return true
    const hay = `${r.requestCode} ${r.student.studentCode} ${r.student.fullName} ${r.description ?? ""}`
    return foldVietnamese(hay).includes(needle)
  })

  const rawIdParam = Number(params.get("id"))
  const idParam = Number.isFinite(rawIdParam) && rawIdParam > 0 ? rawIdParam : 0
  const missingDeepLink = Boolean(idParam > 0 && list.data && !allRows.some((r) => r.requestId === idParam))

  const selectedFromList = idParam > 0 && !missingDeepLink ? allRows.find((r) => r.requestId === idParam) : rows[0]
  const selectedId = missingDeepLink ? null : (selectedFromList?.requestId ?? (rows[0]?.requestId ?? null))
  const selectedItem = selectedFromList ?? (selectedId ? allRows.find((r) => r.requestId === selectedId) : undefined)

  const handleSelectRow = (requestId: number) => {
    set({ id: String(requestId) })
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    }
  }

  return (
    <>
      <PageHeader
        title="Yêu cầu hỗ trợ"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {list.data && (
              <Chip
                className={cn(
                  "px-3 py-1 text-xs",
                  pendingCount > 0 ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200" : "bg-primary-soft text-accent-foreground",
                )}
              >
                <span className="font-semibold tabular-nums">{pendingCount}</span> chờ tiếp nhận
              </Chip>
            )}
            <button
              type="button"
              onClick={() => void list.refetch()}
              disabled={!ready || list.isFetching}
              className={buttonClass.quiet}
            >
              <RefreshCw aria-hidden className="size-4" />
              Làm mới
            </button>
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Tabs.Root
          value={showAll ? "" : activeTab}
          onValueChange={(next) => {
            if (typeof next === "string" && PRIMARY_TABS.some((t) => t.value === next)) {
              set({ tab: next === "pending" ? null : next, id: null })
            }
          }}
        >
          <Tabs.List
            aria-label="Bộ lọc hàng đợi yêu cầu"
            className="relative isolate flex flex-wrap gap-1 rounded-lg border border-line bg-surface-low p-1"
          >
            {!showAll && (
              <Tabs.Indicator
                renderBeforeHydration
                className="ui-tabs-indicator pointer-events-none z-0 rounded-md bg-primary shadow-card"
              />
            )}
            {PRIMARY_TABS.map((t) => {
              const count = allRows.filter((r) => t.match(r, me)).length
              const active = !showAll && t.value === activeTab
              return (
                <Tabs.Tab
                  key={t.value}
                  value={t.value}
                  className={cn(
                    "relative z-10 inline-flex min-h-10 items-center gap-2 rounded-md px-3.5 text-[13px] font-medium transition-colors duration-150",
                    active ? "text-primary-foreground" : "text-foreground hover:bg-card/70",
                  )}
                >
                  <span>{t.label}</span>
                  {list.data && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs leading-none font-semibold tabular-nums",
                        active ? "bg-primary-hover/80 text-primary-foreground" : "bg-card text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  )}
                </Tabs.Tab>
              )
            })}
          </Tabs.List>
        </Tabs.Root>

        <button
          type="button"
          aria-pressed={showAll}
          onClick={() => set({ tab: showAll ? null : "all", id: null })}
          className={cn(
            "inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 text-[13px] font-medium transition-colors",
            showAll
              ? "border-primary bg-primary text-primary-foreground shadow-card"
              : "border-line bg-card text-foreground hover:bg-surface-low",
          )}
        >
          <span>Tất cả</span>
          {list.data && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs leading-none font-semibold tabular-nums",
                showAll ? "bg-primary-hover/80 text-primary-foreground" : "bg-surface-low text-muted-foreground",
              )}
            >
              {allRows.length}
            </span>
          )}
        </button>
      </div>

      {missingDeepLink && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-secondary/30 bg-secondary-soft/50 px-4 py-3 text-xs text-secondary-ink">
          <span>Không tìm thấy yêu cầu #{idParam} trong danh sách hiện tại.</span>
          <button type="button" onClick={() => set({ id: null })} className={buttonClass.rowQuiet}>
            Xóa lọc mã
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <Card className={cn("space-y-4", rows.length === 0 || selectedId === null ? "xl:col-span-12" : "xl:col-span-7")}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="req-search" label="Tìm theo mã theo dõi hoặc sinh viên">
              <input
                id="req-search"
                type="search"
                value={searchInput}
                onChange={(e) => {
                  const next = e.target.value
                  setSearchInput(next)
                  clearTimeout(debounceRef.current)
                  debounceRef.current = setTimeout(() => {
                    set({ q: next.trim() || null, id: null })
                  }, 250)
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder="YC-…, MSSV, họ tên…"
                className={controlClass}
              />
            </Field>
            <Field id="req-issue-group" label="Nhóm vấn đề">
              <select
                id="req-issue-group"
                value={issueGroupFilter}
                onChange={(e) => set({ issueGroup: e.target.value || null, id: null })}
                className={selectClass}
              >
                <option value="">Tất cả nhóm vấn đề</option>
                {ISSUE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {ISSUE_GROUP_LABEL[g]}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {list.isError ? (
            <div className="space-y-3">
              <Notice tone="error">{(list.error as unknown as ApiError)?.message ?? "Không tải được danh sách yêu cầu hỗ trợ."}</Notice>
              <button type="button" onClick={() => void list.refetch()} className={buttonClass.quiet}>
                Thử lại
              </button>
            </div>
          ) : !list.data ? (
            <SkeletonRows rows={4} className="h-11" />
          ) : rows.length === 0 ? (
            <div className="space-y-3">
              <EmptyState
                title={
                  tab === "pending"
                    ? "Hiện không có yêu cầu nào đang chờ tiếp nhận."
                    : "Không có yêu cầu nào khớp bộ lọc."
                }
              />
              {(q || issueGroupFilter) && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      clearTimeout(debounceRef.current)
                      setSearchInput("")
                      set({ q: null, issueGroup: null, id: null })
                    }}
                    className={buttonClass.quiet}
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <ResultCount count={rows.length} noun="yêu cầu" />
              <div className="overflow-x-auto overscroll-x-contain border-t border-line">
                <SlidingTableHover>
                  <table className="w-full min-w-[460px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-line text-xs text-muted-foreground">
                        <th scope="col" className="px-2 py-2.5 font-semibold whitespace-nowrap">Mã</th>
                        <th scope="col" className="px-2 py-2.5 font-semibold whitespace-nowrap">Sinh viên</th>
                        <th scope="col" className="px-2 py-2.5 font-semibold whitespace-nowrap">Gửi lúc</th>
                        <th scope="col" className="px-2 py-2.5 font-semibold whitespace-nowrap">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {rows.map((r) => {
                        const selected = r.requestId === selectedId
                        return (
                          <tr
                            key={r.requestId}
                            onClick={() => handleSelectRow(r.requestId)}
                            className={cn(
                              "cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-primary focus-within:ring-inset",
                              selected && "bg-primary-soft/60",
                            )}
                          >
                            <td className="px-2 py-2 whitespace-nowrap">
                              <button
                                type="button"
                                aria-current={selected ? "true" : undefined}
                                aria-label={`Xem chi tiết yêu cầu ${r.requestCode} của ${r.student.fullName}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleSelectRow(r.requestId)
                                }}
                                className="inline-flex min-h-9 items-center rounded-sm px-1.5 py-1.5 text-xs font-semibold whitespace-nowrap tabular-nums"
                                translate="no"
                              >
                                {r.requestCode}
                              </button>
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="flex items-start gap-2">
                                <UserAvatar src={r.student.avatarUrl} name={r.student.fullName} size="sm" />
                                <div className="min-w-0 space-y-1">
                                  <div>
                                    <div className="truncate font-medium" translate="no">{r.student.fullName}</div>
                                    <div className="text-xs text-muted-foreground tabular-nums" translate="no">
                                      {r.student.studentCode}
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {r.issueGroup && (
                                      <Chip className="bg-surface-low px-2 py-0.5 text-[11px] text-foreground">
                                        {ISSUE_GROUP_LABEL[r.issueGroup]}
                                      </Chip>
                                    )}
                                    {r.latestSurvey?.status === "COMPLETE" && (
                                      <Chip className="bg-primary-soft px-2 py-0.5 text-[11px] text-accent-foreground">
                                        Đã khảo sát
                                      </Chip>
                                    )}
                                    {r.latestSurvey?.status === "INCOMPLETE" && (
                                      <Chip className="bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 ring-1 ring-amber-200">
                                        Khảo sát dở
                                      </Chip>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-2 py-2.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                              {fullDateTimeFmt.format(parseApiDate(r.createdAt))}
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="flex flex-col items-start gap-1">
                                <RequestStatusChip status={r.status} />
                                <span className="text-xs text-muted-foreground">
                                  {r.assignedTo
                                    ? r.assignedTo.counselorId === me
                                      ? `${r.assignedTo.fullName} (bạn)`
                                      : r.assignedTo.fullName
                                    : "Chưa có người nhận"}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </SlidingTableHover>
              </div>
            </>
          )}
        </Card>

        {rows.length > 0 && selectedId !== null && (
          <div ref={detailRef} className="min-w-0 scroll-mt-20 xl:col-span-5">
            <RequestDetailCard
              key={selectedId}
              id={selectedId}
              initialItem={selectedItem}
              currentTab={tab}
              onClaimedSelect={(requestId) => set({ id: String(requestId) })}
              onSwitchToMine={(requestId) => set({ tab: "mine", id: String(requestId) })}
            />
          </div>
        )}
      </div>
    </>
  )
}

function RequestDetailCard({
  id,
  initialItem,
  currentTab,
  onClaimedSelect,
  onSwitchToMine,
}: {
  id: number
  initialItem?: CounselorSupportRequestDto
  currentTab: RequestTab
  onClaimedSelect: (requestId: number) => void
  onSwitchToMine: (requestId: number) => void
}) {
  const ready = useCounselorReady()
  const me = useAuthStore(selectCounselorId)
  const qc = useQueryClient()
  const [claimedMessage, setClaimedMessage] = useState<string | null>(null)
  const [closeOpen, setCloseOpen] = useState(false)
  const [resolutionNote, setResolutionNote] = useState("")
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [scheduleSlotId, setScheduleSlotId] = useState("")
  const [scheduleNote, setScheduleNote] = useState("")

  const detail = useQuery({
    enabled: ready,
    queryKey: ["counselor-support-request", id],
    queryFn: () => supportRequestsApi.getDetail(id),
    initialData: initialItem,
  })

  const openSlotsQuery = useQuery({
    enabled: ready && scheduleOpen,
    queryKey: ["counselor-open-slots-30d"],
    queryFn: () => counselorAppointmentsApi.listUpcomingOpenSlots(30),
  })

  const groupedSlots = useMemo(() => {
    const map = new Map<string, AvailabilitySlotDto[]>()
    for (const s of openSlotsQuery.data ?? []) {
      const key = dateFmt.format(parseApiDate(s.startTime))
      const arr = map.get(key)
      if (arr) arr.push(s)
      else map.set(key, [s])
    }
    return [...map.entries()]
  }, [openSlotsQuery.data])

  const ack = useMutation<CounselorSupportRequestDto, ApiError, number>({
    mutationFn: (requestId) => supportRequestsApi.acknowledge(requestId),
    onSuccess: (updated) => {
      qc.setQueryData<CounselorSupportRequestDto[]>(COUNSELOR_REQUESTS_QUERY_KEY, (prev) =>
        prev ? prev.map((item) => (item.requestId === updated.requestId ? updated : item)) : [updated],
      )
      qc.setQueryData(["counselor-support-request", updated.requestId], updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_REQUESTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["counselor-support-request", updated.requestId] })
      useTicketQueueStore.getState().patch(updated.requestId, {
        status: updated.status,
        acknowledgedAt: updated.acknowledgedAt,
        updatedAt: updated.updatedAt,
      })
      onClaimedSelect(updated.requestId)
      setClaimedMessage(`Đã tiếp nhận yêu cầu ${updated.requestCode}. Yêu cầu đã được gắn cho bạn.`)
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: COUNSELOR_REQUESTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["counselor-support-request", id] })
    },
  })

  const createProfile = useMutation<unknown, ApiError, { studentId: number; requestId: number }>({
    mutationFn: ({ studentId, requestId }) => supportProfilesApi.create({ studentId, linkRequestId: requestId }),
    onSuccess: (_, { requestId }) => {
      void qc.invalidateQueries({ queryKey: ["counselor-support-request", requestId] })
      void qc.invalidateQueries({ queryKey: COUNSELOR_REQUESTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      setClaimedMessage("Đã tạo hồ sơ hỗ trợ và liên kết với yêu cầu này.")
    },
  })

  const closeReq = useMutation<CounselorSupportRequestDto, ApiError, { requestId: number; note: string }>({
    mutationFn: ({ requestId, note }) => supportRequestsApi.close(requestId, note),
    onSuccess: (updated) => {
      setCloseOpen(false)
      setResolutionNote("")
      qc.setQueryData(["counselor-support-request", updated.requestId], updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_REQUESTS_QUERY_KEY })
      setClaimedMessage(`Đã phản hồi và hoàn tất yêu cầu ${updated.requestCode}.`)
    },
  })

  const scheduleReq = useMutation({
    mutationFn: ({ requestId, availabilityId, note }: { requestId: number; availabilityId: number; note?: string }) =>
      supportRequestsApi.schedule(requestId, availabilityId, note),
    onSuccess: (ap) => {
      setScheduleOpen(false)
      setScheduleSlotId("")
      setScheduleNote("")
      void qc.invalidateQueries({ queryKey: ["counselor-support-request", id] })
      void qc.invalidateQueries({ queryKey: COUNSELOR_REQUESTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["counselor-open-slots-30d"] })
      setClaimedMessage(`Đã đặt lịch hẹn tham vấn ${slotLabel(ap.startTime)} và hoàn tất yêu cầu.`)
    },
  })

  if (detail.isError) {
    return (
      <section aria-label="Lỗi tải chi tiết yêu cầu" className="space-y-3 rounded-xl border border-line bg-card p-6 shadow-card">
        <Notice tone="error">
          {(detail.error as unknown as ApiError)?.message ?? "Không tải được chi tiết yêu cầu hỗ trợ."}
        </Notice>
        <button type="button" onClick={() => void detail.refetch()} className={buttonClass.quiet}>
          Thử lại
        </button>
      </section>
    )
  }

  if (!detail.data) return <SkeletonRows rows={3} className="h-32 rounded-xl" />

  const r = detail.data
  const survey = r.latestSurvey
  const canClaim = r.status === "PENDING" && r.assignedTo === null
  const phone = r.contactPhone ?? r.student.phoneNumber
  const assignedToMe = me !== null && r.assignedTo?.counselorId === me
  const surveyHref = survey
    ? `/surveys?tab=results&resultId=${survey.resultId}&q=${encodeURIComponent(r.student.studentCode)}`
    : `/surveys?tab=results&q=${encodeURIComponent(r.student.studentCode)}`
  const actionHeading = canClaim
    ? "Tiếp nhận yêu cầu"
    : r.status === "CLOSED"
      ? "Kết quả xử lý"
      : "Xử lý yêu cầu"

  return (
    <section aria-labelledby="request-detail-title" className="space-y-6 rounded-xl border border-line bg-card p-6 shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 id="request-detail-title" className="text-lg font-semibold tabular-nums" translate="no">
          {r.requestCode}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {r.issueGroup && <Chip>{ISSUE_GROUP_LABEL[r.issueGroup]}</Chip>}
          <RequestStatusChip status={r.status} />
        </div>
      </header>

      <div className="space-y-1">
        <SectionLabel>Sinh viên</SectionLabel>
        <div className="flex items-start gap-3">
          <UserAvatar src={r.student.avatarUrl} name={r.student.fullName} size="md" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm">
              <span className="font-semibold" translate="no">{r.student.fullName}</span>
              <span className="text-muted-foreground" translate="no"> · {r.student.studentCode}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {r.student.faculty ?? "Chưa cập nhật khoa"}
              {r.student.major ? ` · ${r.student.major}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
          {r.student.email && <span translate="no">{r.student.email}</span>}
          {phone && (
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline tabular-nums"
              translate="no"
            >
              <Phone aria-hidden className="size-3.5" />
              {phone}
            </a>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <SectionLabel>Nội dung yêu cầu</SectionLabel>
        <p className="text-xs text-muted-foreground tabular-nums">
          Gửi lúc {fullDateTimeFmt.format(parseApiDate(r.createdAt))}
        </p>
        <p className="rounded-lg bg-surface-low p-3 text-sm whitespace-pre-line">
          {r.description ?? "Sinh viên không nhập mô tả."}
        </p>
      </div>

      <div className="space-y-2">
        <SectionLabel className="mb-0">Kết quả khảo sát gần nhất</SectionLabel>
        {survey ? (
          <div className="space-y-1 rounded-lg border border-line bg-surface-low/60 p-3 text-sm">
            {survey.surveyTitle && (
              <p className="text-xs font-medium text-muted-foreground">
                {survey.surveyTitle}
                {survey.surveyVersion ? ` · Phiên bản ${survey.surveyVersion}` : ""}
              </p>
            )}
            <p className="font-medium">
              {survey.bandLabel ?? "Chưa đủ dữ liệu"}
              {survey.score !== null && (
                <span className="text-muted-foreground tabular-nums">
                  {" "}
                  · {survey.score}
                  {survey.maxScore !== null ? `/${survey.maxScore}` : ""} điểm
                </span>
              )}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
              {survey.createdAt && <span className="tabular-nums">Nộp lúc {fullDateTimeFmt.format(parseApiDate(survey.createdAt))}</span>}
              <Link href={surveyHref} className="font-medium text-primary hover:underline">
                Xem chi tiết khảo sát
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sinh viên chưa thực hiện khảo sát tâm lý.</p>
        )}
        <p className="flex items-start gap-2 rounded-lg bg-secondary-soft/60 p-3 text-xs text-secondary-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Điểm khảo sát chỉ để tham khảo. Quyết định tiếp nhận và hướng hỗ trợ do chuyên viên đánh giá.
        </p>
      </div>

      <div className="space-y-4 border-t border-line pt-4">
        <SectionLabel className="mb-0">{actionHeading}</SectionLabel>

        <div aria-live="polite" className="empty:hidden">
          {ack.error ? (
            <Notice tone="error">{ack.error.message}</Notice>
          ) : createProfile.error ? (
            <Notice tone="error">{createProfile.error.message}</Notice>
          ) : (
            claimedMessage && <Notice tone="success">{claimedMessage}</Notice>
          )}
        </div>

        {canClaim ? (
          <div className="space-y-3">
            <p className="rounded-lg bg-surface-low p-3 text-xs text-muted-foreground">
              Yêu cầu đang nằm trong danh sách chung và chưa có chuyên viên phụ trách. Bấm tiếp nhận để nhận xử lý yêu cầu này.
            </p>
            <button
              type="button"
              onClick={() => ack.mutate(r.requestId)}
              disabled={ack.isPending}
              aria-busy={ack.isPending || undefined}
              className={cn(buttonClass.primary, "w-full")}
            >
              <Hand aria-hidden className="size-4" />
              {ack.isPending ? "Đang tiếp nhận…" : "Tiếp nhận yêu cầu"}
            </button>
          </div>
        ) : r.assignedTo !== null ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border border-line bg-surface-low p-3 text-sm">
              <UserCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium" translate="no">
                  {r.assignedTo.fullName}
                  {assignedToMe && (
                    <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                      Bạn
                    </span>
                  )}
                </p>
                {r.assignedTo.specialization && (
                  <p className="text-xs text-muted-foreground">{r.assignedTo.specialization}</p>
                )}
                {r.acknowledgedAt && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Tiếp nhận lúc {fullDateTimeFmt.format(parseApiDate(r.acknowledgedAt))}
                  </p>
                )}
              </div>
            </div>

            {assignedToMe ? (
              <div className="space-y-3">
                {r.status === "CLOSED" && r.resolutionNote && (
                  <div className="rounded-lg border border-primary/30 bg-primary-soft/50 p-3.5 text-sm">
                    <p className="text-xs font-semibold text-primary">Phản hồi hoàn tất đã gửi cho sinh viên</p>
                    <p className="mt-1 whitespace-pre-line text-foreground">{r.resolutionNote}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {r.status !== "CLOSED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          scheduleReq.reset()
                          setScheduleSlotId("")
                          setScheduleNote("")
                          setScheduleOpen(true)
                        }}
                        className={buttonClass.primary}
                      >
                        <CalendarPlus aria-hidden className="size-4" />
                        Hẹn lịch tham vấn
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeReq.reset()
                          setResolutionNote("")
                          setCloseOpen(true)
                        }}
                        className={buttonClass.secondary}
                      >
                        <CheckCircle2 aria-hidden className="size-4" />
                        Phản hồi & Hoàn tất
                      </button>
                    </>
                  )}
                  {currentTab !== "mine" && r.status !== "CLOSED" && (
                    <button
                      type="button"
                      onClick={() => onSwitchToMine(r.requestId)}
                      className={buttonClass.quiet}
                    >
                      Xem trong Của tôi
                    </button>
                  )}
                  {r.profileId !== null ? (
                    <Link href={`/profiles?id=${r.profileId}`} className={buttonClass.quiet}>
                      Mở hồ sơ hỗ trợ
                    </Link>
                  ) : (
                    r.status !== "CLOSED" && (
                      <button
                        type="button"
                        onClick={() => createProfile.mutate({ studentId: r.student.studentId, requestId: r.requestId })}
                        disabled={createProfile.isPending}
                        className={buttonClass.quiet}
                      >
                        {createProfile.isPending ? "Đang tạo hồ sơ…" : "Tạo hồ sơ hỗ trợ"}
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : (
              !claimedMessage && (
                <Notice tone="info">Yêu cầu này đã được chuyên viên {r.assignedTo.fullName} tiếp nhận.</Notice>
              )
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{r.statusNote}</p>
        )}
      </div>

      <ConfirmDialog
        open={closeOpen}
        title={`Phản hồi & hoàn tất ${r.requestCode}`}
        description="Nội dung phản hồi sẽ được lưu lại và gửi thông báo trực tiếp đến sinh viên trên ứng dụng."
        confirmLabel="Gửi phản hồi & Hoàn tất"
        pending={closeReq.isPending}
        confirmDisabled={!resolutionNote.trim()}
        onConfirm={() => closeReq.mutate({ requestId: r.requestId, note: resolutionNote.trim() })}
        onClose={() => setCloseOpen(false)}
      >
        <Field id="close-resolution" label="Nội dung phản hồi cho sinh viên *">
          <textarea
            id="close-resolution"
            rows={4}
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            maxLength={2000}
            placeholder="Nhập tóm tắt hướng hỗ trợ / tư vấn đã thực hiện cho sinh viên…"
            className={cn(controlClass, "h-auto min-h-24 py-2.5")}
          />
        </Field>
        {closeReq.error && <Notice tone="error">{closeReq.error.message}</Notice>}
      </ConfirmDialog>

      <ConfirmDialog
        open={scheduleOpen}
        title={`Hẹn lịch tham vấn từ ${r.requestCode}`}
        description="Hệ thống sẽ tự động gắn hồ sơ hỗ trợ, tạo lịch hẹn đã xác nhận, gửi thông báo trên ứng dụng cho sinh viên và hoàn tất yêu cầu này."
        confirmLabel="Đặt lịch & Hoàn tất"
        pending={scheduleReq.isPending}
        confirmDisabled={!scheduleSlotId || openSlotsQuery.isPending}
        onConfirm={() =>
          scheduleReq.mutate({
            requestId: r.requestId,
            availabilityId: Number(scheduleSlotId),
            note: scheduleNote.trim() || undefined,
          })
        }
        onClose={() => setScheduleOpen(false)}
      >
        <Field id="schedule-slot" label="Chọn suất trống của bạn *">
          <select
            id="schedule-slot"
            value={scheduleSlotId}
            disabled={openSlotsQuery.isPending}
            onChange={(e) => setScheduleSlotId(e.target.value)}
            className={selectClass}
          >
            <option value="">
              {openSlotsQuery.isPending ? "Đang tải suất trống…" : "-- Chọn khung giờ trống --"}
            </option>
            {groupedSlots.map(([day, slots]) => (
              <optgroup key={day} label={day}>
                {slots.map((s) => (
                  <option key={s.availabilityId} value={String(s.availabilityId)}>
                    {hhmm(s.startTime)}–{hhmm(s.endTime)}
                    {s.location ? ` · ${s.location}` : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {openSlotsQuery.isError ? (
            <div className="mt-2 space-y-2">
              <Notice tone="error">Không tải được danh sách suất trống trong 30 ngày tới.</Notice>
              <button type="button" onClick={() => void openSlotsQuery.refetch()} className={buttonClass.rowQuiet}>
                Thử lại
              </button>
            </div>
          ) : (
            !openSlotsQuery.isPending &&
            groupedSlots.length === 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                Chưa có suất trống trong 30 ngày tới.{" "}
                <Link href="/schedule" className="font-medium text-primary hover:underline">
                  Mở lịch làm việc để tạo suất mới
                </Link>
                .
              </p>
            )
          )}
        </Field>
        <Field id="schedule-note" label="Ghi chú gửi kèm (tùy chọn)">
          <textarea
            id="schedule-note"
            rows={2}
            value={scheduleNote}
            onChange={(e) => setScheduleNote(e.target.value)}
            maxLength={1000}
            placeholder="vd: Nhớ mang theo tài liệu học tập hoặc đến trước 5 phút…"
            className={cn(controlClass, "h-auto min-h-16 py-2")}
          />
        </Field>
        {scheduleReq.error && <Notice tone="error">{scheduleReq.error.message}</Notice>}
      </ConfirmDialog>
    </section>
  )
}
