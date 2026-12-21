"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Check, Edit2, RotateCcw, Search, ShieldAlert, UserCheck } from "lucide-react"
import { useMemo, useState } from "react"
import { APPOINTMENT_STATUS_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { dateFmt, fromISODate, parseApiDate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  COUNSELOR_PROFILE_DETAIL_KEY,
  COUNSELOR_PROFILES_QUERY_KEY,
  type CounselorProfileDetailDto,
  type CounselorProfileListItemDto,
  supportProfilesApi,
} from "@/lib/api/support-profiles"
import type { ApiError, ID, ProfileStatus } from "@/types"
import { buttonClass, controlClass, Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { EmptyState, SkeletonRows } from "../panel"
import { listCardClass, ProfileStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

const fmtDate = (iso: string | null) => (iso ? dateFmt.format(iso.length === 10 ? fromISODate(iso) : parseApiDate(iso)) : null)

type TabFilter = "all" | ProfileStatus

const TAB_OPTIONS: { value: TabFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "IN_PROGRESS", label: "Đang hỗ trợ" },
  { value: "CLOSED", label: "Đã kết thúc" },
]

export function ProfilesView() {
  const ready = useCounselorReady()
  const { params, set } = useSearchParamState()

  const tab = (TAB_OPTIONS.find((t) => t.value === params.get("tab"))?.value ?? "all") as TabFilter
  const q = params.get("q") ?? ""

  const apiStatus = tab === "all" ? undefined : tab
  const list = useQuery({
    enabled: ready,
    queryKey: [...COUNSELOR_PROFILES_QUERY_KEY, apiStatus, q],
    queryFn: () => supportProfilesApi.list(apiStatus, q),
  })

  const rows = useMemo(() => list.data ?? [], [list.data])
  const idParam = Number(params.get("id"))
  const selectedId = idParam > 0 ? idParam : (rows[0]?.profileId ?? null)

  return (
    <>
      <PageHeader
        title="Hồ sơ được giao"
        actions={
          <div className="flex items-center gap-2">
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

      {/* Bộ lọc tab và ô tìm kiếm */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Bộ lọc trạng thái hồ sơ">
          {TAB_OPTIONS.map((t) => {
            const active = t.value === tab
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => set({ tab: t.value === "all" ? null : t.value, id: null })}
                className={cn(
                  "rounded-full px-4 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "border border-white/30 bg-surface-low/92 text-muted-foreground backdrop-blur-sm hover:bg-surface-high hover:text-foreground"
                )}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            defaultValue={q}
            placeholder="Tìm MSSV hoặc họ tên..."
            onChange={(e) => {
              const val = e.target.value.trim()
              set({ q: val || null, id: null })
            }}
            className={cn(controlClass, "pl-9 text-xs")}
          />
        </div>
      </div>

      {list.isError && (
        <div className="mb-4">
          <Notice tone="error">{(list.error as unknown as ApiError)?.message || "Không tải được danh sách hồ sơ."}</Notice>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-label="Danh sách hồ sơ" className="flex flex-col gap-3.5 lg:col-span-5">
          {!list.data ? (
            <SkeletonRows rows={3} className="h-24 rounded-xl" />
          ) : rows.length === 0 ? (
            <EmptyState title="Không tìm thấy hồ sơ nào phù hợp." />
          ) : (
            rows.map((p) => (
              <ProfileCard
                key={p.profileId}
                p={p}
                selected={p.profileId === selectedId}
                onSelect={() => set({ id: String(p.profileId) })}
              />
            ))
          )}
        </section>
        <div className="min-w-0 lg:col-span-7">
          {selectedId ? <ProfileDetailCard key={selectedId} id={selectedId} /> : null}
        </div>
      </div>
    </>
  )
}

function ProfileCard({ p, selected, onSelect }: { p: CounselorProfileListItemDto; selected: boolean; onSelect: () => void }) {
  const followUpLate = p.nextFollowUpDate !== null && p.status !== "CLOSED" && p.nextFollowUpDate < toISODate(new Date())
  return (
    <button type="button" onClick={onSelect} aria-current={selected ? "true" : undefined} className={listCardClass(selected)}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold" translate="no">
          {p.fullName}
        </span>
        <ProfileStatusChip status={p.status} />
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        MSSV: <span className="font-medium text-foreground">{p.studentCode}</span> · Tiếp nhận:{" "}
        <span className="font-medium text-foreground">{fmtDate(p.receivedDate)}</span>
      </span>
      <span className="block text-xs text-muted-foreground">
        Hỗ trợ gần nhất: <span className="font-medium text-foreground">{fmtDate(p.lastSupportAt) ?? "Chưa có buổi"}</span>
      </span>
      <span className="block text-xs text-muted-foreground">
        Theo dõi tiếp:{" "}
        <span className={cn("font-medium", followUpLate ? "text-sos-ink" : "text-foreground")}>
          {fmtDate(p.nextFollowUpDate) ?? "Chưa đặt"}
          {followUpLate && " (đã quá hạn)"}
        </span>
      </span>
      {p.needsRecontact && <span className="mt-1 block text-xs font-medium text-amber-800">Cần liên hệ lại</span>}
    </button>
  )
}

type HistoryEntry = { key: string; at: string; content: React.ReactNode }

function buildHistory(p: CounselorProfileDetailDto): HistoryEntry[] {
  const entries: HistoryEntry[] = [{ key: "received", at: `${p.receivedDate}T00:00:00`, content: "Hồ sơ được tiếp nhận" }]
  for (const s of p.sessions) {
    entries.push({
      key: `s${s.sessionId}`,
      at: s.sessionTime,
      content: (
        <>
          Phiên tham vấn #{s.sessionId} · {s.editor.fullName} ·{" "}
          <Link href={`/appointments/${s.appointmentId}/session`} className="font-medium text-secondary hover:underline">
            xem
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
    entries.push({ key: `a${a.appointmentId}`, at: a.startTime, content: `Lịch hẹn · ${APPOINTMENT_STATUS_LABEL[a.status]}` })
  }
  for (const s of p.surveyResults) {
    entries.push({
      key: `q${s.resultId}`,
      at: s.createdAt,
      content: `Khảo sát: ${s.surveyTitle ?? "Bài test"} · Điểm: ${s.score ?? 0} ${s.bandLabel ? `(${s.bandLabel})` : ""} · ${s.status === "COMPLETE" ? "Hoàn tất" : "Chưa hoàn thành"}`,
    })
  }
  for (const a of p.assignments) {
    entries.push({
      key: `t${a.assignmentId}`,
      at: a.assignedAt,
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

  // Quản lý sửa tóm tắt
  const [isEditingSummary, setIsEditingSummary] = useState(false)
  const [summaryDraft, setSummaryDraft] = useState("")
  const [summaryError, setSummaryError] = useState<string | null>(null)

  // Quản lý đóng/mở hồ sơ
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [statusNote, setStatusNote] = useState("")

  const updateSummaryMutation = useMutation({
    mutationFn: (newSummary: string) => supportProfilesApi.updateSummary(Number(id), newSummary),
    onSuccess: (updated) => {
      qc.setQueryData(COUNSELOR_PROFILE_DETAIL_KEY(Number(id)), updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      setIsEditingSummary(false)
      setSummaryError(null)
    },
    onError: (err: ApiError) => {
      setSummaryError(err.message || "Không lưu được tóm tắt.")
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ nextStatus, note }: { nextStatus: ProfileStatus; note?: string }) =>
      supportProfilesApi.updateStatus(Number(id), nextStatus, note),
    onSuccess: (updated) => {
      qc.setQueryData(COUNSELOR_PROFILE_DETAIL_KEY(Number(id)), updated)
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      setStatusModalOpen(false)
      setStatusNote("")
    },
    onError: (err: ApiError) => {
      alert(err.message || "Không cập nhật được trạng thái hồ sơ.")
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
    <section aria-labelledby="profile-title" className="ui-glass-surface rounded-xl border border-white/40 bg-card/94 p-6 shadow-[0_12px_32px_rgb(2_20_24/0.28)] backdrop-blur-md">
      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="profile-title" className="text-lg font-semibold" translate="no">
            {p.student.fullName}
          </h2>
          <p className="text-xs text-muted-foreground">
            MSSV: <span className="font-semibold text-foreground" translate="no">{p.student.studentCode}</span> · Khoa: {p.student.faculty ?? "Chưa rõ"} · Tiếp nhận {fmtDate(p.receivedDate)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ProfileStatusChip status={p.status} />
          {p.status === "IN_PROGRESS" ? (
            <button
              type="button"
              onClick={() => {
                setStatusNote(p.summary ?? "")
                setStatusModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-low px-3 py-1 text-xs font-medium text-foreground hover:bg-surface-high"
            >
              <UserCheck aria-hidden className="size-3.5 text-secondary" />
              Đóng hồ sơ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateStatusMutation.mutate({ nextStatus: "IN_PROGRESS" })}
              disabled={updateStatusMutation.isPending}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface-low px-3 py-1 text-xs font-medium text-foreground hover:bg-surface-high"
            >
              <RotateCcw aria-hidden className="size-3.5 text-primary" />
              {updateStatusMutation.isPending ? "Đang mở lại..." : "Mở lại hồ sơ"}
            </button>
          )}
        </div>
      </div>

      <div className="mb-5 mt-4 rounded-lg bg-surface-low p-3.5">
        <div className="flex items-center justify-between">
          <SectionLabel>Tóm tắt quá trình hỗ trợ</SectionLabel>
          {!isEditingSummary && (
            <button
              type="button"
              onClick={startEditSummary}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <Edit2 aria-hidden className="size-3" />
              Chỉnh sửa
            </button>
          )}
        </div>

        {isEditingSummary ? (
          <form onSubmit={handleSaveSummary} className="mt-2 space-y-2">
            <textarea
              rows={3}
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              placeholder="Nhập ghi chú tóm tắt tiến trình can thiệp và hỗ trợ sinh viên..."
              className={cn(controlClass, "h-auto min-h-20 py-2 text-xs")}
              autoFocus
            />
            {summaryError && <p className="text-xs text-sos">{summaryError}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditingSummary(false)}
                className="rounded-md border border-line px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-high"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={updateSummaryMutation.isPending}
                className={cn(buttonClass.primary, "px-3 py-1 text-xs")}
              >
                <Check aria-hidden className="size-3.5" />
                {updateSummaryMutation.isPending ? "Đang lưu..." : "Lưu tóm tắt"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-1 text-[13px] text-foreground leading-relaxed">
            {p.summary ? p.summary : <span className="italic text-muted-foreground">Chưa có tóm tắt quá trình. Bấm &ldquo;Chỉnh sửa&rdquo; để thêm ghi chú.</span>}
          </p>
        )}
      </div>

      <div className="mb-5">
        <SectionLabel>Kế hoạch theo dõi</SectionLabel>
        {plan ? (
          <div className="mt-1 rounded-lg border border-line/60 bg-surface-low/50 p-3 text-[13px]">
            <p className="font-medium text-foreground">{plan.plan ?? "Chưa ghi chi tiết kế hoạch"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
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

      <div className="mb-7">
        <SectionLabel>Lịch sử hoạt động & tương tác</SectionLabel>
        <ol className="divide-y divide-line border-t border-line text-[13px]">
          {buildHistory(p).map((e) => (
            <li key={e.key} className="flex items-baseline gap-3 py-2.5">
              <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{fmtDate(e.at)}</span>
              <span className="min-w-0">{e.content}</span>
            </li>
          ))}
        </ol>
      </div>

      {p.status !== "CLOSED" && (
        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
          {toRecord ? (
            <Link href={`/appointments/${toRecord.appointmentId}/session`} className={buttonClass.primary}>
              Ghi phiếu tham vấn
            </Link>
          ) : (
            <Link
              href="/appointments"
              className={buttonClass.primary}
              title="Sinh viên đặt lịch trên ứng dụng; chuyên viên xác nhận tại trang Lịch hẹn"
            >
              Xem lịch hẹn
            </Link>
          )}
          <Link href={`/alerts/new?student=${p.student.studentId}&profile=${p.profileId}`} className={buttonClass.quiet}>
            <ShieldAlert aria-hidden className="size-4 text-sos" />
            Khởi tạo cảnh báo khẩn
          </Link>
        </div>
      )}

      {/* Modal xác nhận Đóng hồ sơ */}
      {statusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-xl border border-line">
            <h3 className="text-base font-semibold text-foreground">Xác nhận đóng hồ sơ hỗ trợ</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Đóng hồ sơ cho sinh viên <b className="text-foreground">{p.student.fullName}</b> ({p.student.studentCode}). Bạn có thể bổ sung ghi chú kết luận cuối cùng bên dưới.
            </p>
            <div className="mt-4">
              <label className="block text-xs font-medium text-foreground mb-1">Tóm tắt kết luận ca hỗ trợ:</label>
              <textarea
                rows={3}
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Ghi chú kết quả can thiệp, tình trạng tâm lý của sinh viên khi kết thúc..."
                className={cn(controlClass, "h-auto min-h-20 py-2 text-xs")}
              />
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-surface-high"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => updateStatusMutation.mutate({ nextStatus: "CLOSED", note: statusNote })}
                disabled={updateStatusMutation.isPending}
                className="rounded-lg bg-sos px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                {updateStatusMutation.isPending ? "Đang xử lý..." : "Xác nhận đóng hồ sơ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
