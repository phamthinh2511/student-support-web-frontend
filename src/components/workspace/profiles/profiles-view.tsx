"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, ClipboardList, Edit2, RotateCcw, Search, ShieldAlert, Siren, Stethoscope, UserCheck, X } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { APPOINTMENT_STATUS_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { dateFmt, fromISODate, parseApiDate, timeFmt, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  COUNSELOR_PROFILE_DETAIL_KEY,
  COUNSELOR_PROFILES_QUERY_KEY,
  type CounselorProfileDetailDto,
  type CounselorProfileListItemDto,
  supportProfilesApi,
} from "@/lib/api/support-profiles"
import type { ApiError, ID, ProfileStatus } from "@/types"
import { buttonClass, ConfirmDialog, controlClass, Field, Notice, PageHeader, ResultCount, useSearchParamState } from "@/components/common/ui"
import { EmptyState, SkeletonRows } from "../panel"
import { ProfileStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

const fmtDate = (iso: string | null) => (iso ? dateFmt.format(iso.length === 10 ? fromISODate(iso) : parseApiDate(iso)) : null)

const fmtHistoryAt = (iso: string) => {
  if (iso.length === 10 || iso.endsWith("T00:00:00")) return fmtDate(iso.slice(0, 10)) ?? ""
  const d = parseApiDate(iso)
  return `${dateFmt.format(d)} ${timeFmt.format(d)}`
}

const isFollowUpLate = (p: CounselorProfileListItemDto, today: string) =>
  p.nextFollowUpDate !== null && p.status !== "CLOSED" && p.nextFollowUpDate < today

type TabFilter = "all" | "attention" | ProfileStatus

const TAB_OPTIONS: { value: TabFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "attention", label: "Cần chú ý" },
  { value: "IN_PROGRESS", label: "Đang hỗ trợ" },
  { value: "CLOSED", label: "Đã kết thúc" },
]

type HistoryCategory = "all" | "clinical" | "survey"

const HISTORY_FILTERS: { value: HistoryCategory; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "clinical", label: "Tham vấn & SOS" },
  { value: "survey", label: "Khảo sát" },
]

const HISTORY_LIMIT = 8

export function ProfilesView() {
  const ready = useCounselorReady()
  const { params, set } = useSearchParamState()

  const tab = (TAB_OPTIONS.find((t) => t.value === params.get("tab"))?.value ?? "all") as TabFilter
  const q = params.get("q") ?? ""

  const [searchInput, setSearchInput] = useState(q)
  const [prevQ, setPrevQ] = useState(q)
  if (prevQ !== q) {
    setPrevQ(q)
    setSearchInput(q)
  }

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === q) return
    const timer = window.setTimeout(() => {
      set({ q: trimmed || null, id: null })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, q, set])

  const apiStatus = tab === "IN_PROGRESS" || tab === "CLOSED" ? tab : undefined
  const list = useQuery({
    enabled: ready,
    queryKey: [...COUNSELOR_PROFILES_QUERY_KEY, apiStatus, q],
    queryFn: () => supportProfilesApi.list(apiStatus, q),
  })

  const today = toISODate(new Date())
  const rawRows = useMemo(() => list.data ?? [], [list.data])
  const attentionCount = useMemo(
    () => rawRows.filter((p) => isFollowUpLate(p, today) || p.needsRecontact).length,
    [rawRows, today],
  )
  const rows = useMemo(
    () => (tab === "attention" ? rawRows.filter((p) => isFollowUpLate(p, today) || p.needsRecontact) : rawRows),
    [rawRows, tab, today],
  )
  const idParam = Number(params.get("id"))
  const selectedId = idParam > 0 ? idParam : (rows[0]?.profileId ?? null)

  return (
    <>
      <PageHeader
        title="Hồ sơ được giao"
        actions={
          <button
            type="button"
            onClick={() => void list.refetch()}
            disabled={!ready || list.isFetching}
            className={buttonClass.quiet}
          >
            Làm mới
          </button>
        }
      />

      {/* Thanh lọc + tìm kiếm đồng bộ chiều cao */}
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-line bg-card p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc trạng thái hồ sơ">
          {TAB_OPTIONS.map((t) => {
            const active = t.value === tab
            const showCount = t.value === "attention" && attentionCount > 0
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={active}
                onClick={() => set({ tab: t.value === "all" ? null : t.value, id: null })}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-surface-low text-muted-foreground hover:bg-surface-high hover:text-foreground",
                )}
              >
                {t.label}
                {showCount && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] leading-4 tabular-nums",
                      active ? "bg-white/25 text-white" : "bg-amber-100 text-amber-800",
                    )}
                  >
                    {attentionCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchInput}
            aria-label="Tìm theo MSSV hoặc họ tên"
            placeholder="Tìm MSSV hoặc họ tên…"
            onChange={(e) => setSearchInput(e.target.value)}
            className={cn(controlClass, "h-10 pr-9 pl-9 text-xs")}
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => {
                setSearchInput("")
                set({ q: null, id: null })
              }}
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {list.isError && (
        <div className="mb-4">
          <Notice tone="error">{(list.error as unknown as ApiError)?.message || "Không tải được danh sách hồ sơ."}</Notice>
        </div>
      )}

      {list.data && (
        <div className="mb-2.5">
          <ResultCount count={rows.length} noun="hồ sơ" />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-label="Danh sách hồ sơ" className="lg:col-span-5">
          {!list.data ? (
            <SkeletonRows rows={4} className="h-20 rounded-xl" />
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-line bg-card p-4 shadow-card">
              <EmptyState title="Không tìm thấy hồ sơ nào phù hợp." />
            </div>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card shadow-card">
              {rows.map((p) => (
                <ProfileRow
                  key={p.profileId}
                  p={p}
                  today={today}
                  selected={p.profileId === selectedId}
                  onSelect={() => set({ id: String(p.profileId) })}
                />
              ))}
            </div>
          )}
        </section>

        <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-7 lg:max-h-[calc(100svh-6.5rem)] lg:overflow-y-auto">
          {selectedId ? (
            <ProfileDetailCard key={selectedId} id={selectedId} />
          ) : (
            <div className="rounded-xl border border-line bg-card p-6 shadow-card">
              <EmptyState title="Chọn một hồ sơ ở danh sách bên trái để xem chi tiết." />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function ProfileRow({
  p,
  today,
  selected,
  onSelect,
}: {
  p: CounselorProfileListItemDto
  today: string
  selected: boolean
  onSelect: () => void
}) {
  const followUpLate = isFollowUpLate(p, today)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "relative block w-full px-4 py-3 text-left transition-colors duration-150 ease-[var(--ease-out)]",
        selected
          ? "bg-primary-soft/35 before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary"
          : "hover:bg-surface-low/80",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-foreground" translate="no">
          {p.fullName}
        </span>
        <ProfileStatusChip status={p.status} />
      </span>

      <span className="mt-1 block truncate text-xs text-muted-foreground tabular-nums">
        <span translate="no">{p.studentCode}</span> · Tiếp nhận {fmtDate(p.receivedDate)}
      </span>

      <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
        {followUpLate ? (
          <span className="rounded bg-sos-soft px-1.5 py-0.5 font-semibold text-sos-ink tabular-nums">
            Quá hạn · {fmtDate(p.nextFollowUpDate)}
          </span>
        ) : p.needsRecontact ? (
          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
            Cần liên hệ lại
          </span>
        ) : (
          <span className="text-muted-foreground tabular-nums">
            Theo dõi tiếp: <span className="font-medium text-foreground">{fmtDate(p.nextFollowUpDate) ?? "Chưa đặt"}</span>
          </span>
        )}
      </span>
    </button>
  )
}

type HistoryEntry = {
  key: string
  at: string
  category: Exclude<HistoryCategory, "all">
  icon: React.ReactNode
  content: React.ReactNode
}

function buildHistory(p: CounselorProfileDetailDto): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    {
      key: "received",
      at: `${p.receivedDate}T00:00:00`,
      category: "clinical",
      icon: <UserCheck aria-hidden className="size-3.5 text-primary" />,
      content: "Hồ sơ được tiếp nhận",
    },
  ]
  for (const s of p.sessions) {
    entries.push({
      key: `s${s.sessionId}`,
      at: s.sessionTime,
      category: "clinical",
      icon: <Stethoscope aria-hidden className="size-3.5 text-primary" />,
      content: (
        <>
          Phiên tham vấn #{s.sessionId} · {s.editor.fullName} ·{" "}
          <Link href={`/appointments/${s.appointmentId}/session`} className="font-medium text-secondary hover:underline">
            Xem phiên #{s.sessionId}
          </Link>
        </>
      ),
    })
  }
  for (const r of p.requests) {
    const href = r.source === "NORMAL" ? `/requests?id=${r.requestId}` : `/tickets?id=${r.requestId}`
    entries.push({
      key: `r${r.requestId}`,
      at: r.createdAt,
      category: "clinical",
      icon: <Siren aria-hidden className="size-3.5 text-sos" />,
      content: (
        <>
          {REQUEST_SOURCE_LABEL[r.source]}{" "}
          <Link href={href} className="font-medium text-secondary hover:underline" translate="no">
            {r.requestCode}
          </Link>
          {r.severityLevel && ` · ${SEVERITY_LABEL[r.severityLevel]}`} · {REQUEST_STATUS_LABEL[r.status]}
        </>
      ),
    })
  }
  for (const a of p.appointments.filter((x) => x.status === "NO_SHOW" || x.status === "CANCELLED" || x.status === "EXPIRED")) {
    entries.push({
      key: `a${a.appointmentId}`,
      at: a.startTime,
      category: "clinical",
      icon: <UserCheck aria-hidden className="size-3.5 text-muted-foreground" />,
      content: `Lịch hẹn · ${APPOINTMENT_STATUS_LABEL[a.status]}`,
    })
  }
  for (const s of p.surveyResults) {
    entries.push({
      key: `q${s.resultId}`,
      at: s.createdAt,
      category: "survey",
      icon: <ClipboardList aria-hidden className="size-3.5 text-secondary" />,
      content: `Khảo sát: ${s.surveyTitle ?? "Bài test"} · Điểm: ${s.score ?? 0} ${s.bandLabel ? `(${s.bandLabel})` : ""} · ${s.status === "COMPLETE" ? "Hoàn tất" : "Chưa hoàn thành"}`,
    })
  }
  for (const a of p.assignments) {
    entries.push({
      key: `t${a.assignmentId}`,
      at: a.assignedAt,
      category: "clinical",
      icon: <UserCheck aria-hidden className="size-3.5 text-muted-foreground" />,
      content: a.from ? `Chuyển hồ sơ từ ${a.from.fullName} sang ${a.to.fullName}` : `Giao cho ${a.to.fullName}`,
    })
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at))
}

function ProfileDetailCard({ id }: { id: ID }) {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const q = useQuery({
    enabled: ready,
    queryKey: COUNSELOR_PROFILE_DETAIL_KEY(Number(id)),
    queryFn: () => supportProfilesApi.get(Number(id)),
  })

  const [isEditingSummary, setIsEditingSummary] = useState(false)
  const [summaryDraft, setSummaryDraft] = useState("")
  const [summaryError, setSummaryError] = useState<string | null>(null)

  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [statusNote, setStatusNote] = useState("")
  const [statusError, setStatusError] = useState<string | null>(null)

  const [historyFilter, setHistoryFilter] = useState<HistoryCategory>("all")
  const [showAllHistory, setShowAllHistory] = useState(false)

  const updateSummaryMutation = useMutation({
    mutationFn: (newSummary: string) => supportProfilesApi.updateSummary(Number(id), newSummary),
    onSuccess: (updated) => {
      qc.setQueryData(COUNSELOR_PROFILE_DETAIL_KEY(Number(id)), updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      setIsEditingSummary(false)
      setSummaryError(null)
      toast.success("Đã lưu tóm tắt quá trình hỗ trợ.")
    },
    onError: (err: ApiError) => {
      setSummaryError(err.message || "Không lưu được tóm tắt.")
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ nextStatus, note }: { nextStatus: ProfileStatus; note?: string }) =>
      supportProfilesApi.updateStatus(Number(id), nextStatus, note),
    onSuccess: (updated, vars) => {
      qc.setQueryData(COUNSELOR_PROFILE_DETAIL_KEY(Number(id)), updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      setStatusModalOpen(false)
      setStatusNote("")
      setStatusError(null)
      toast.success(vars.nextStatus === "CLOSED" ? "Đã đóng hồ sơ hỗ trợ." : "Đã mở lại hồ sơ hỗ trợ.")
    },
    onError: (err: ApiError, vars) => {
      const msg = err.message || "Không cập nhật được trạng thái hồ sơ."
      if (vars.nextStatus === "CLOSED") {
        setStatusError(msg)
      } else {
        toast.error(msg)
      }
    },
  })

  if (q.isError) return <Notice tone="error">{(q.error as unknown as ApiError).message}</Notice>
  if (!q.data) return <SkeletonRows rows={3} className="h-32 rounded-xl" />

  const p = q.data
  const plan = p.latestPlan
  const today = toISODate(new Date())
  const toRecord =
    p.appointments.find((a) => a.needsSessionNote) ??
    p.appointments.find((a) => a.status === "CONFIRMED" && toISODate(parseApiDate(a.startTime)) <= today)

  const allHistory = buildHistory(p)
  const filteredHistory = historyFilter === "all" ? allHistory : allHistory.filter((h) => h.category === historyFilter)
  const visibleHistory = showAllHistory ? filteredHistory : filteredHistory.slice(0, HISTORY_LIMIT)
  const remainingHistory = filteredHistory.length - visibleHistory.length

  function startEditSummary() {
    setSummaryDraft(p.summary ?? "")
    setIsEditingSummary(true)
    setSummaryError(null)
  }

  function handleSaveSummary(e: React.FormEvent) {
    e.preventDefault()
    updateSummaryMutation.mutate(summaryDraft.trim())
  }

  return (
    <section aria-labelledby="profile-title" className="rounded-xl border border-line bg-card p-5 shadow-card sm:p-6">
      {/* Header + nút trạng thái */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="profile-title" className="text-lg font-semibold text-foreground" translate="no">
            {p.student.fullName}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            MSSV <span className="font-semibold text-foreground" translate="no">{p.student.studentCode}</span> · Khoa {p.student.faculty ?? "Chưa rõ"} · Tiếp nhận {fmtDate(p.receivedDate)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ProfileStatusChip status={p.status} />
          {p.status === "IN_PROGRESS" ? (
            <button
              type="button"
              onClick={() => {
                setStatusNote(p.summary ?? "")
                setStatusError(null)
                setStatusModalOpen(true)
              }}
              className={buttonClass.rowQuiet}
            >
              <UserCheck aria-hidden className="mr-1.5 size-3.5 text-secondary" />
              Đóng hồ sơ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateStatusMutation.mutate({ nextStatus: "IN_PROGRESS" })}
              disabled={updateStatusMutation.isPending}
              className={buttonClass.rowQuiet}
            >
              <RotateCcw aria-hidden className="mr-1.5 size-3.5 text-primary" />
              {updateStatusMutation.isPending ? "Đang mở lại…" : "Mở lại hồ sơ"}
            </button>
          )}
        </div>
      </div>

      {/* Thanh hành động chính đưa lên đầu để không bị lịch sử đẩy xuống đáy */}
      {p.status !== "CLOSED" && (
        <div className="mt-4 space-y-2 border-y border-line py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {toRecord ? (
              <Link href={`/appointments/${toRecord.appointmentId}/session`} className={buttonClass.primary}>
                Ghi phiếu tham vấn
              </Link>
            ) : (
              <Link href="/appointments" className={buttonClass.primary}>
                Xem lịch hẹn
              </Link>
            )}
            <Link href={`/alerts/new?student=${p.student.studentId}&profile=${p.profileId}`} className={buttonClass.quiet}>
              <ShieldAlert aria-hidden className="size-4 text-sos" />
              Khởi tạo cảnh báo khẩn
            </Link>
          </div>
          {!toRecord && (
            <p className="text-xs text-muted-foreground">
              Sinh viên đặt lịch trên ứng dụng; chuyên viên xác nhận tại trang Lịch hẹn để ghi phiếu tham vấn.
            </p>
          )}
        </div>
      )}

      {/* Tóm tắt quá trình hỗ trợ */}
      <div className="mt-5 rounded-lg bg-surface-low p-3.5">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel className="mb-0">Tóm tắt quá trình hỗ trợ</SectionLabel>
          {!isEditingSummary && (
            <button type="button" onClick={startEditSummary} className={buttonClass.rowQuiet}>
              <Edit2 aria-hidden className="mr-1.5 size-3.5" />
              Chỉnh sửa
            </button>
          )}
        </div>

        {isEditingSummary ? (
          <form onSubmit={handleSaveSummary} className="mt-2.5 space-y-2">
            <textarea
              rows={3}
              aria-label="Tóm tắt quá trình hỗ trợ"
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              placeholder="Nhập ghi chú tóm tắt tiến trình can thiệp và hỗ trợ sinh viên…"
              className={cn(controlClass, "h-auto min-h-20 py-2 text-xs")}
              autoFocus
            />
            {summaryError && (
              <p role="alert" className="text-xs font-medium text-sos-ink">
                {summaryError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setIsEditingSummary(false)} className={buttonClass.rowQuiet}>
                Hủy
              </button>
              <button type="submit" disabled={updateSummaryMutation.isPending} className={buttonClass.rowPrimary}>
                <Check aria-hidden className="mr-1.5 size-3.5" />
                {updateSummaryMutation.isPending ? "Đang lưu…" : "Lưu tóm tắt"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-2 text-[13px] leading-relaxed text-foreground">
            {p.summary ? p.summary : <span className="italic text-muted-foreground">Chưa có tóm tắt quá trình. Bấm &ldquo;Chỉnh sửa&rdquo; để thêm ghi chú.</span>}
          </p>
        )}
      </div>

      {/* Kế hoạch theo dõi */}
      <div className="mt-5">
        <SectionLabel>Kế hoạch theo dõi</SectionLabel>
        {plan ? (
          <div className="mt-1 rounded-lg border border-line bg-surface-low/50 p-3.5 text-[13px]">
            <p className="font-medium text-foreground">{plan.plan ?? "Chưa ghi chi tiết kế hoạch"}</p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Hẹn theo dõi tiếp: <b className="font-semibold text-foreground">{fmtDate(plan.nextFollowUpDate) ?? "Chưa đặt lịch hẹn"}</b>
            </p>
            {plan.referralResult && <p className="mt-1 text-xs text-muted-foreground">Chuyển tuyến: {plan.referralResult}</p>}
            <p className="mt-1 text-xs text-muted-foreground">
              Phiên bản #{plan.version} · Cập nhật bởi {plan.editor.fullName}
            </p>
          </div>
        ) : (
          <p className="mt-1 text-[13px] text-muted-foreground">Chưa có kế hoạch hỗ trợ chính thức. Ghi phiên tham vấn để thiết lập kế hoạch.</p>
        )}
      </div>

      {/* Lịch sử hoạt động (có phân loại & thu gọn sau 8 mục) */}
      <div className="mt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionLabel className="mb-0">Lịch sử hoạt động ({filteredHistory.length})</SectionLabel>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Lọc lịch sử hoạt động">
            {HISTORY_FILTERS.map((hf) => {
              const active = historyFilter === hf.value
              return (
                <button
                  key={hf.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setHistoryFilter(hf.value)
                    setShowAllHistory(false)
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    active ? "bg-primary-soft text-accent-foreground" : "text-muted-foreground hover:bg-surface-low hover:text-foreground",
                  )}
                >
                  {hf.label}
                </button>
              )
            })}
          </div>
        </div>

        {visibleHistory.length === 0 ? (
          <p className="border-t border-line py-3 text-xs text-muted-foreground">Chưa có hoạt động thuộc mục này.</p>
        ) : (
          <ol className="divide-y divide-line border-t border-line text-[13px]">
            {visibleHistory.map((e) => (
              <li key={e.key} className="flex items-start gap-2.5 py-2.5">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-low">{e.icon}</span>
                <div className="min-w-0 flex-1">
                  <div>{e.content}</div>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{fmtHistoryAt(e.at)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}

        {remainingHistory > 0 && (
          <button
            type="button"
            onClick={() => setShowAllHistory(true)}
            className={cn(buttonClass.rowQuiet, "mt-2 w-full justify-center")}
          >
            Xem thêm ({remainingHistory} mục)
          </button>
        )}
      </div>

      {/* Modal đóng hồ sơ chuẩn ConfirmDialog (Esc, backdrop, focus trap, tone="primary") */}
      <ConfirmDialog
        open={statusModalOpen}
        title="Xác nhận đóng hồ sơ hỗ trợ"
        description={
          <>
            Đóng hồ sơ cho sinh viên <b className="text-foreground">{p.student.fullName}</b> ({p.student.studentCode}). Bạn có thể bổ sung ghi chú kết luận cuối cùng bên dưới.
          </>
        }
        confirmLabel="Xác nhận đóng hồ sơ"
        tone="primary"
        pending={updateStatusMutation.isPending}
        onConfirm={() => updateStatusMutation.mutate({ nextStatus: "CLOSED", note: statusNote })}
        onClose={() => {
          setStatusModalOpen(false)
          setStatusError(null)
        }}
      >
        <Field id="close-profile-note" label="Tóm tắt kết luận ca hỗ trợ">
          <textarea
            id="close-profile-note"
            rows={3}
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            placeholder="Ghi chú kết quả can thiệp, tình trạng tâm lý của sinh viên khi kết thúc…"
            className={cn(controlClass, "h-auto min-h-20 py-2 text-xs")}
            autoFocus
          />
        </Field>
        {statusError && <Notice tone="error">{statusError}</Notice>}
      </ConfirmDialog>
    </section>
  )
}
