"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Info } from "lucide-react"
import { useState } from "react"
import { ISSUE_GROUP_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { dateTimeFmt } from "@/lib/format"
import { cn } from "@/lib/utils"
import { mockCounselorApi, type SupportRequestRow } from "@/mocks"
import { selectCounselorId, useAuthStore, useTicketQueueStore } from "@/stores"
import type { ApiError, ID, RequestDetail, SeverityLevel } from "@/types"
import { buttonClass, Card, controlClass, Field, Notice, ResultCount, selectClass, useSearchParamState, PageHeader } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "../panel"
import { RequestStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

type StatusFilter = "unclassified" | "classified" | "closed" | "all"

const STATUS_FILTER: { value: StatusFilter; label: string; match: (r: SupportRequestRow) => boolean }[] = [
  { value: "unclassified", label: "Chưa phân loại", match: (r) => r.severityLevel === null && r.status !== "CLOSED" },
  { value: "classified", label: "Đã phân loại, đang xử lý", match: (r) => r.severityLevel !== null && r.status !== "CLOSED" },
  { value: "closed", label: "Đã kết thúc", match: (r) => r.status === "CLOSED" },
  { value: "all", label: "Tất cả", match: () => true },
]

const SEVERITY_OPTIONS: { value: SeverityLevel; label: string; hint?: string }[] = [
  { value: "NORMAL", label: SEVERITY_LABEL.NORMAL, hint: "Sinh viên tự đặt lịch theo suất trống" },
  { value: "PRIORITY", label: SEVERITY_LABEL.PRIORITY, hint: "Chuyên viên chủ động gọi trong ngày" },
  { value: "EMERGENCY", label: "Chuyển quy trình khẩn cấp", hint: "Mở màn hình khởi tạo cảnh báo sau khi lưu" },
]

/** So khớp không phân biệt hoa thường và dấu tiếng Việt. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d").toLowerCase()

export function RequestsView() {
  const ready = useCounselorReady()
  const { params, set } = useSearchParamState()
  const status = (STATUS_FILTER.find((f) => f.value === params.get("status"))?.value ?? "unclassified") as StatusFilter
  const q = params.get("q") ?? ""
  const list = useQuery({ enabled: ready, queryKey: ["support-requests"], queryFn: mockCounselorApi.listSupportRequests })

  const needle = fold(q.trim())
  const match = STATUS_FILTER.find((f) => f.value === status)!.match
  const rows = (list.data ?? []).filter(
    (r) => match(r) && (!needle || fold(`${r.requestCode} ${r.student.studentCode} ${r.student.fullName}`).includes(needle)),
  )
  const idParam = Number(params.get("id"))
  const selectedId = idParam > 0 ? idParam : (rows[0]?.requestId ?? null)

  return (
    <>
      <PageHeader title="Yêu cầu hỗ trợ" />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <Card className="space-y-4 xl:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="req-search" label="Tìm theo mã theo dõi hoặc tên">
              <input
                id="req-search"
                type="search"
                defaultValue={q}
                onChange={(e) => set({ q: e.target.value || null, id: null })}
                autoComplete="off"
                spellCheck={false}
                placeholder="REQ-…, MSSV, họ tên…"
                className={controlClass}
              />
            </Field>
            <Field id="req-status" label="Trạng thái">
              <select id="req-status" value={status} onChange={(e) => set({ status: e.target.value === "unclassified" ? null : e.target.value, id: null })} className={selectClass}>
                {STATUS_FILTER.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {!list.data ? (
            <SkeletonRows rows={4} className="h-11" />
          ) : rows.length === 0 ? (
            <EmptyState title="Không có yêu cầu nào khớp bộ lọc." />
          ) : (
            <>
              <ResultCount count={rows.length} noun="yêu cầu" />
              <div className="overflow-x-auto overscroll-x-contain border-t border-line">
                <table className="w-full min-w-[540px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line text-xs text-muted-foreground">
                      <th scope="col" className="px-2 py-3 font-semibold">Mã theo dõi</th>
                      <th scope="col" className="px-2 py-3 font-semibold">Sinh viên</th>
                      <th scope="col" className="px-2 py-3 font-semibold">Nhóm</th>
                      <th scope="col" className="px-2 py-3 font-semibold">Gửi lúc</th>
                      <th scope="col" className="px-2 py-3 font-semibold">Khảo sát</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => {
                      const selected = r.requestId === selectedId
                      return (
                        <tr
                          key={r.requestId}
                          onClick={() => set({ id: String(r.requestId) })}
                          className={cn("cursor-pointer transition-colors", selected ? "bg-primary-soft/60" : "hover:bg-surface-low")}
                        >
                          <td className="px-2 py-3">
                            <button
                              type="button"
                              aria-current={selected ? "true" : undefined}
                              onClick={(e) => {
                                e.stopPropagation()
                                set({ id: String(r.requestId) })
                              }}
                              className="rounded-sm font-semibold tabular-nums"
                              translate="no"
                            >
                              {r.requestCode}
                            </button>
                          </td>
                          <td className="px-2 py-3" translate="no">{r.student.fullName}</td>
                          <td className="px-2 py-3 text-muted-foreground">{r.issueGroup ? ISSUE_GROUP_LABEL[r.issueGroup] : "—"}</td>
                          <td className="px-2 py-3 text-muted-foreground tabular-nums">{dateTimeFmt.format(new Date(r.createdAt))}</td>
                          <td className="px-2 py-3">
                            {r.surveyStatus === "COMPLETE" ? (
                              <Chip className="bg-primary-soft text-accent-foreground">Hoàn tất</Chip>
                            ) : r.surveyStatus === "INCOMPLETE" ? (
                              <Chip>Chưa đủ dữ liệu</Chip>
                            ) : (
                              <span className="text-muted-foreground">–</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>

        <div className="min-w-0 xl:col-span-5">{selectedId && <ClassifyCard key={selectedId} id={selectedId} />}</div>
      </div>
    </>
  )
}

function ClassifyCard({ id }: { id: ID }) {
  const ready = useCounselorReady()
  const me = useAuthStore(selectCounselorId)
  const router = useRouter()
  const qc = useQueryClient()
  const detail = useQuery({ enabled: ready, queryKey: ["request", id], queryFn: () => mockCounselorApi.getRequest(id) })
  const counselors = useQuery({ enabled: ready, queryKey: ["counselors"], queryFn: mockCounselorApi.listCounselors })
  const [severity, setSeverity] = useState<SeverityLevel | null>(null)
  const [counselorId, setCounselorId] = useState<ID | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const save = useMutation<unknown, ApiError, { r: RequestDetail; level: SeverityLevel; to: ID }>({
    mutationFn: ({ r, level, to }) => mockCounselorApi.classify(r.requestId, { severityLevel: level, counselorId: to }),
    onSuccess: (_, { r, level }) => {
      void qc.invalidateQueries({ queryKey: ["support-requests"] })
      void qc.invalidateQueries({ queryKey: ["request", id] })
      // Đếm "yêu cầu chờ phân loại" trên sidebar.
      useTicketQueueStore.getState().patch(id, { severityLevel: level, status: "ACKNOWLEDGED", acknowledgedAt: new Date().toISOString() })
      if (level === "EMERGENCY") {
        const profile = r.profileId ? `&profile=${r.profileId}` : ""
        router.push(`/alerts/new?student=${r.studentId}${profile}`)
      } else {
        setSaved("Đã lưu phân loại.")
      }
    },
  })

  if (!detail.data) return <SkeletonRows rows={3} className="h-32 rounded-xl" />
  const r = detail.data
  const closed = r.status === "CLOSED"
  const level = severity ?? r.severityLevel
  const assignee = counselorId ?? r.assignedTo ?? me
  const survey = r.latestSurvey

  return (
    <section aria-labelledby="classify-title" className="space-y-6 rounded-xl border border-line bg-card p-6 shadow-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 id="classify-title" className="text-lg font-semibold tabular-nums" translate="no">
          {r.requestCode}
        </h2>
        {closed ? (
          <RequestStatusChip status="CLOSED" />
        ) : r.severityLevel ? (
          <Chip className="bg-primary-soft text-accent-foreground">{SEVERITY_LABEL[r.severityLevel]}</Chip>
        ) : (
          <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">Chưa phân loại</Chip>
        )}
      </header>

      <div>
        <SectionLabel>Sinh viên</SectionLabel>
        <p className="text-sm">
          <span className="font-semibold" translate="no">{r.student.fullName}</span>
          <span className="text-muted-foreground"> · {r.student.studentCode} · {r.student.faculty ?? "Chưa cập nhật khoa"}</span>
        </p>
      </div>

      <div>
        <SectionLabel>Mô tả của sinh viên</SectionLabel>
        <p className="text-sm">{r.description ?? "Sinh viên không nhập mô tả."}</p>
      </div>

      <div className="space-y-2">
        <SectionLabel className="mb-0">Kết quả khảo sát</SectionLabel>
        {survey ? (
          <p className="text-sm font-medium">
            {survey.bandLabel ?? "Chưa đủ dữ liệu"}
            {survey.score !== null && <span className="text-muted-foreground"> · {survey.score} điểm</span>}
            <span className="text-muted-foreground"> · Phiên bản {survey.surveyVersion}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Sinh viên chưa làm khảo sát.</p>
        )}
        <p className="flex items-start gap-2 rounded-lg bg-secondary-soft/60 p-3 text-xs text-secondary-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Điểm khảo sát chỉ để tham khảo. Mức xử lý do chuyên viên quyết định.
        </p>
      </div>

      <form
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (level && assignee) save.mutate({ r, level, to: assignee })
        }}
      >
        <fieldset disabled={closed} className="space-y-3">
          <legend className="mb-2 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">Mức xử lý</legend>
          {SEVERITY_OPTIONS.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="radio"
                name="severity"
                value={o.value}
                checked={level === o.value}
                onChange={() => {
                  setSeverity(o.value)
                  setSaved(null)
                }}
                className="mt-1 size-4 accent-primary"
              />
              <span>
                <span className={cn(level === o.value && "font-medium")}>{o.label}</span>
                {o.hint && <span className="block text-xs text-muted-foreground">{o.hint}</span>}
              </span>
            </label>
          ))}
        </fieldset>

        <Field id="assigned-counselor" label="Chuyên viên phụ trách hồ sơ">
          <select
            id="assigned-counselor"
            value={assignee ?? ""}
            disabled={closed}
            onChange={(e) => {
              setCounselorId(Number(e.target.value))
              setSaved(null)
            }}
            className={selectClass}
          >
            {(counselors.data ?? []).map((c) => (
              <option key={c.counselorId} value={c.counselorId}>
                {c.counselorId === me ? `${c.fullName} (bạn)` : c.fullName}
              </option>
            ))}
          </select>
        </Field>

        <div aria-live="polite" className="empty:hidden">
          {save.error ? <Notice tone="error">{save.error.message}</Notice> : saved && <Notice tone="success">{saved}</Notice>}
        </div>

        {!closed && (
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={!level || save.isPending} className={buttonClass.primary}>
              {save.isPending ? "Đang lưu…" : level === "EMERGENCY" ? "Lưu và khởi tạo cảnh báo" : "Lưu phân loại"}
            </button>
            <Link href={`/alerts/new?student=${r.studentId}${r.profileId ? `&profile=${r.profileId}` : ""}`} className={buttonClass.quiet}>
              Khởi tạo cảnh báo
            </Link>
          </div>
        )}
      </form>
    </section>
  )
}
