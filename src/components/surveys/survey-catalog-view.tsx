"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, ClipboardCheck, Copy, FilePlus2, Pencil, Power, RefreshCw, ShieldAlert, Trash2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { surveysApi, type SurveyDto } from "@/lib/api/surveys"
import { dateFmt, fullDateTimeFmt, parseApiDate } from "@/lib/format"
import { foldVietnamese } from "@/lib/text"
import { cn } from "@/lib/utils"
import type { ApiError } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, Field, Notice, ResultCount, useSearchParamState } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "@/components/workspace/panel"
import { listCardClass, SectionLabel } from "@/components/workspace/status"
import { CreateSurveyDialog } from "./create-survey-dialog"

type StatusFilter = "ALL" | "ACTIVE" | "APPROVED" | "DRAFT"

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" },
  { value: "ACTIVE", label: "Đang phát hành" },
  { value: "APPROVED", label: "Đã duyệt · Chờ bật" },
  { value: "DRAFT", label: "Bản nháp" },
]

function SurveyStatusChip({ s }: { s: SurveyDto }) {
  if (s.isActiveVersion) {
    return <Chip className="bg-primary-soft text-accent-foreground">Đang phát hành</Chip>
  }
  if (s.isApproved) {
    return <Chip className="bg-secondary-soft text-secondary-ink">Đã duyệt · Chờ kích hoạt</Chip>
  }
  return <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">Bản nháp · Chờ duyệt</Chip>
}

export function SurveyCatalogView({
  role,
  ready,
}: {
  role: "ADMIN" | "COUNSELOR"
  ready: boolean
}) {
  const qc = useQueryClient()
  const { params, set } = useSearchParamState()
  const detailRef = useRef<HTMLElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const urlSearch = params.get("cq") ?? ""
  const rawStatus = params.get("cstatus")
  const statusFilter: StatusFilter =
    rawStatus === "ACTIVE" || rawStatus === "APPROVED" || rawStatus === "DRAFT" ? rawStatus : "ALL"
  const rawSelectedId = Number(params.get("surveyId"))
  const selectedId = Number.isFinite(rawSelectedId) && rawSelectedId > 0 ? rawSelectedId : null

  const [searchInput, setSearchInput] = useState(urlSearch)
  useEffect(() => {
    setSearchInput(urlSearch)
  }, [urlSearch])
  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const [dialogState, setDialogState] = useState<{ mode: "create" | "edit" | "clone"; survey: SurveyDto | null } | null>(null)
  const [confirmApprove, setConfirmApprove] = useState<SurveyDto | null>(null)
  const [confirmActivate, setConfirmActivate] = useState<SurveyDto | null>(null)
  const [confirmDeactivate, setConfirmDeactivate] = useState<SurveyDto | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<SurveyDto | null>(null)
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null)

  const surveysQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "list"],
    queryFn: surveysApi.listAll,
  })

  const allSurveys = useMemo(() => surveysQuery.data ?? [], [surveysQuery.data])
  const currentActiveSurvey = useMemo(() => allSurveys.find((s) => s.isActiveVersion) ?? null, [allSurveys])

  const counts = useMemo(() => {
    const active = allSurveys.filter((s) => s.isActiveVersion).length
    const approvedIdle = allSurveys.filter((s) => s.isApproved && !s.isActiveVersion).length
    const draft = allSurveys.filter((s) => !s.isApproved).length
    return { ALL: allSurveys.length, ACTIVE: active, APPROVED: approvedIdle, DRAFT: draft }
  }, [allSurveys])

  const filtered = useMemo(() => {
    const q = foldVietnamese(urlSearch.trim())
    return allSurveys.filter((s) => {
      if (statusFilter === "ACTIVE" && !s.isActiveVersion) return false
      if (statusFilter === "APPROVED" && (!s.isApproved || s.isActiveVersion)) return false
      if (statusFilter === "DRAFT" && s.isApproved) return false
      if (q) {
        const hay = foldVietnamese(`${s.title} ${s.version} ${s.source ?? ""}`)
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allSurveys, urlSearch, statusFilter])

  const selected = useMemo(() => {
    if (filtered.length === 0) return null
    return filtered.find((s) => s.surveyId === selectedId) ?? filtered[0]
  }, [filtered, selectedId])

  const selectSurvey = (id: number, shouldScroll = false) => {
    set({ surveyId: String(id) })
    if (shouldScroll && typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    }
  }

  const clearFilters = () => {
    clearTimeout(debounceRef.current)
    setSearchInput("")
    set({ cq: null, cstatus: null, surveyId: null })
  }

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ["surveys"] })
    void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
  }

  const approveMutation = useMutation({
    mutationFn: (surveyId: number) => surveysApi.approve(surveyId),
    onSuccess: (survey) => {
      setConfirmApprove(null)
      set({ surveyId: String(survey.surveyId) })
      invalidateAll()
      const msg = `Đã phê duyệt "${survey.title}" (${survey.version}). Quản trị viên có thể kích hoạt phát hành cho sinh viên.`
      toast.success(msg)
      setNotice({ tone: "success", text: msg })
    },
    onError: (err: ApiError) => {
      setConfirmApprove(null)
      const msg = err?.message || "Không thể phê duyệt bộ khảo sát."
      toast.error(msg)
      setNotice({ tone: "error", text: msg })
    },
  })

  const activateMutation = useMutation({
    mutationFn: (surveyId: number) => surveysApi.activate(surveyId),
    onSuccess: (survey) => {
      setConfirmActivate(null)
      set({ surveyId: String(survey.surveyId) })
      invalidateAll()
      const msg = `Đã kích hoạt "${survey.title}" (${survey.version}) làm bộ khảo sát hoạt động duy nhất toàn hệ thống.`
      toast.success(msg)
      setNotice({ tone: "success", text: msg })
    },
    onError: (err: ApiError) => {
      setConfirmActivate(null)
      const msg = err?.message || "Không thể kích hoạt bộ khảo sát."
      toast.error(msg)
      setNotice({ tone: "error", text: msg })
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: (surveyId: number) => surveysApi.deactivate(surveyId),
    onSuccess: (survey) => {
      setConfirmDeactivate(null)
      set({ surveyId: String(survey.surveyId) })
      invalidateAll()
      const msg = `Đã tắt kích hoạt "${survey.title}" (${survey.version}). Hiện chưa có bộ khảo sát nào phát hành cho sinh viên.`
      toast.success(msg)
      setNotice({ tone: "success", text: msg })
    },
    onError: (err: ApiError) => {
      setConfirmDeactivate(null)
      const msg = err?.message || "Không thể tắt kích hoạt bộ khảo sát."
      toast.error(msg)
      setNotice({ tone: "error", text: msg })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (surveyId: number) => surveysApi.delete(surveyId),
    onSuccess: () => {
      const deletedTitle = confirmDelete ? `${confirmDelete.title} (${confirmDelete.version})` : ""
      setConfirmDelete(null)
      set({ surveyId: null })
      invalidateAll()
      const msg = `Đã xóa bộ khảo sát ${deletedTitle}.`
      toast.success(msg)
      setNotice({ tone: "success", text: msg })
    },
    onError: (err: ApiError) => {
      setConfirmDelete(null)
      const msg = err?.message || "Không thể xóa bộ khảo sát."
      toast.error(msg)
      setNotice({ tone: "error", text: msg })
    },
  })

  const hasFilters = Boolean(urlSearch.trim() || statusFilter !== "ALL")

  return (
    <div className="space-y-4">
      <div aria-live="polite" className="empty:hidden">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      </div>

      {/* Banner bộ khảo sát đang phát hành duy nhất toàn hệ thống */}
      {currentActiveSurvey ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft/90 px-4 py-3 text-sm text-accent-foreground shadow-card">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 aria-hidden className="size-4 shrink-0 text-primary" />
            <span>
              Đang phát hành duy nhất toàn hệ thống: <b>{currentActiveSurvey.title}</b> ({currentActiveSurvey.version})
            </span>
          </div>
          <button
            type="button"
            onClick={() => selectSurvey(currentActiveSurvey.surveyId, true)}
            className="inline-flex min-h-9 items-center rounded-md px-2 text-xs font-semibold text-primary hover:bg-primary-soft hover:underline"
          >
            Xem chi tiết
          </button>
        </div>
      ) : (
        !surveysQuery.isPending && (
          <Notice tone="info">
            Hiện chưa có bộ khảo sát nào đang kích hoạt phát hành cho sinh viên. Quản trị viên có thể chọn một bộ đã phê duyệt để kích hoạt.
          </Notice>
        )
      )}

      {/* Thanh lọc trạng thái dạng pill (thay thế KPI tĩnh & dropdown trùng) + tìm kiếm */}
      <Card className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái bộ khảo sát">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                onClick={() => set({ cstatus: f.value === "ALL" ? null : f.value, surveyId: null })}
                className={cn(
                  "inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-card"
                    : "border-line bg-surface-low/60 text-foreground hover:bg-surface-low",
                )}
              >
                <span>{f.label}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs leading-none tabular-nums",
                    active ? "bg-primary-hover/80 text-primary-foreground" : "bg-card text-muted-foreground",
                  )}
                >
                  {counts[f.value]}
                </span>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <Field id="survey-search" label="Tìm bộ khảo sát">
            <input
              id="survey-search"
              type="search"
              value={searchInput}
              onChange={(e) => {
                const next = e.target.value
                setSearchInput(next)
                clearTimeout(debounceRef.current)
                debounceRef.current = setTimeout(() => {
                  set({ cq: next.trim() || null, surveyId: null })
                }, 250)
              }}
              placeholder="Tên khảo sát, phiên bản hoặc nguồn…"
              className={controlClass}
            />
          </Field>
          <button
            type="button"
            onClick={() => void surveysQuery.refetch()}
            disabled={surveysQuery.isFetching}
            className={buttonClass.quiet}
          >
            <RefreshCw aria-hidden className="size-4" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setDialogState({ mode: "create", survey: null })}
            className={role === "ADMIN" ? buttonClass.secondary : buttonClass.primary}
          >
            <FilePlus2 aria-hidden className="size-4" />
            Tạo bộ khảo sát
          </button>
        </div>
      </Card>

      {/* Master-detail */}
      {surveysQuery.isPending ? (
        <SkeletonRows rows={3} className="h-28 rounded-xl" />
      ) : surveysQuery.isError ? (
        <div className="space-y-3">
          <Notice tone="error">
            {(surveysQuery.error as unknown as ApiError)?.message || "Không tải được danh sách bộ khảo sát."}
          </Notice>
          <button type="button" onClick={() => void surveysQuery.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="space-y-3">
          <EmptyState
            title={
              allSurveys.length === 0
                ? "Chưa có bộ khảo sát nào trong hệ thống. Bấm 'Tạo bộ khảo sát' để bắt đầu."
                : "Không có bộ khảo sát nào khớp bộ lọc hiện tại."
            }
          />
          {hasFilters && allSurveys.length > 0 && (
            <div className="flex justify-center">
              <button type="button" onClick={clearFilters} className={buttonClass.quiet}>
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Danh sách bên trái */}
          <section aria-label="Danh sách bộ khảo sát" className="flex flex-col gap-3 lg:col-span-5">
            <ResultCount
              count={filtered.length}
              noun="bộ khảo sát"
              className="text-xs font-medium text-muted-foreground"
            />
            {filtered.map((s) => (
              <button
                key={s.surveyId}
                type="button"
                onClick={() => selectSurvey(s.surveyId, true)}
                aria-current={selected?.surveyId === s.surveyId ? "true" : undefined}
                className={listCardClass(selected?.surveyId === s.surveyId)}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{s.title}</span>
                  <Chip>{s.version}</Chip>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <SurveyStatusChip s={s} />
                  <span className="text-xs text-muted-foreground tabular-nums">{s.questions.length} câu hỏi</span>
                </div>
                <p className="mt-2 truncate text-xs text-muted-foreground">
                  {s.source ?? "Chưa ghi nguồn tham khảo"} · Tạo {dateFmt.format(parseApiDate(s.createdAt))}
                </p>
              </button>
            ))}
          </section>

          {/* Chi tiết bên phải */}
          {selected && (
            <section
              ref={detailRef}
              aria-label="Chi tiết bộ khảo sát"
              className="min-w-0 scroll-mt-20 space-y-5 rounded-xl border border-line bg-card p-6 shadow-card lg:col-span-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{selected.title}</h2>
                    <Chip>{selected.version}</Chip>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Nguồn: <span className="font-medium text-foreground">{selected.source ?? "Không có"}</span>
                  </p>
                </div>
                <SurveyStatusChip s={selected} />
              </div>

              {/* Metadata */}
              <div className="grid grid-cols-1 gap-3 rounded-lg bg-surface-low p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Người tạo bản nháp: </span>
                  <span className="font-medium text-foreground">{selected.createdByName ?? "Chưa rõ"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Thời điểm tạo: </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {fullDateTimeFmt.format(parseApiDate(selected.createdAt))}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Chuyên viên phê duyệt: </span>
                  <span className="font-medium text-foreground">
                    {selected.approvedByName ?? "Chưa phê duyệt"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Thời điểm duyệt: </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {selected.approvedAt ? fullDateTimeFmt.format(parseApiDate(selected.approvedAt)) : "—"}
                  </span>
                </div>
              </div>

              {/* Thao tác quản lý bản nháp / nhân bản / xóa */}
              <div className="flex flex-wrap items-center gap-2">
                {!selected.isApproved && (
                  <button
                    type="button"
                    onClick={() => setDialogState({ mode: "edit", survey: selected })}
                    className={buttonClass.rowQuiet}
                  >
                    <Pencil aria-hidden className="mr-1.5 size-3.5" />
                    Chỉnh sửa bản nháp
                  </button>
                )}
                {selected.isApproved && (
                  <button
                    type="button"
                    onClick={() => setDialogState({ mode: "clone", survey: selected })}
                    className={buttonClass.rowQuiet}
                  >
                    <Copy aria-hidden className="mr-1.5 size-3.5" />
                    Nhân bản sang phiên bản mới
                  </button>
                )}
                {!selected.isActiveVersion && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(selected)}
                    className={buttonClass.rowDestructive}
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                    Xóa
                  </button>
                )}
              </div>

              {/* Khối hành động RBAC (Counselor duyệt, Admin kích hoạt/tắt) */}
              <div>
                <SectionLabel>Trạng thái phê duyệt & Phát hành</SectionLabel>
                {!selected.isApproved ? (
                  role === "COUNSELOR" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-xs leading-5 text-amber-900">
                        Bộ đề này đang ở trạng thái <b>Bản nháp</b> và chưa hiển thị cho sinh viên. Với vai trò Chuyên viên tâm lý, bạn có thẩm quyền thẩm định và phê duyệt nội dung chuyên môn; sau đó Quản trị viên sẽ kích hoạt phát hành.
                      </p>
                      <button
                        type="button"
                        onClick={() => setConfirmApprove(selected)}
                        className={buttonClass.primary}
                      >
                        <ClipboardCheck aria-hidden className="size-4" />
                        Phê duyệt bộ khảo sát
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs leading-5 text-amber-900">
                      <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
                      <div>
                        <p className="font-semibold">Đang chờ Chuyên viên tâm lý phê duyệt</p>
                        <p className="mt-0.5">
                          Quản trị viên chỉ được phép soạn thảo/sửa bản nháp và kích hoạt bộ đã được chuyên viên phê duyệt.
                        </p>
                      </div>
                    </div>
                  )
                ) : !selected.isActiveVersion ? (
                  role === "ADMIN" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-secondary/30 bg-secondary-soft/40 p-4">
                      <p className="text-xs leading-5 text-secondary-ink">
                        Bộ khảo sát đã được chuyên viên phê duyệt. Kích hoạt để đặt làm <b>bộ khảo sát duy nhất</b> phát hành cho sinh viên trên ứng dụng di động.
                      </p>
                      <button
                        type="button"
                        onClick={() => setConfirmActivate(selected)}
                        className={buttonClass.primary}
                      >
                        <Power aria-hidden className="size-4" />
                        Kích hoạt phát hành
                      </button>
                    </div>
                  ) : (
                    <Notice tone="info">
                      Bộ khảo sát đã được phê duyệt. Vui lòng chờ Quản trị viên kích hoạt phát hành cho sinh viên.
                    </Notice>
                  )
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary-soft/60 p-4">
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-accent-foreground">
                      <CheckCircle2 aria-hidden className="size-4 shrink-0 text-primary" />
                      Bộ khảo sát này đang phát hành chính thức cho sinh viên trên ứng dụng di động.
                    </span>
                    {role === "ADMIN" && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeactivate(selected)}
                        className={buttonClass.rowQuiet}
                      >
                        <Power aria-hidden className="mr-1.5 size-3.5" />
                        Tắt kích hoạt
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Danh sách câu hỏi */}
              <div>
                <SectionLabel>Nội dung câu hỏi ({selected.questions.length} câu)</SectionLabel>
                <ol className="space-y-3">
                  {selected.questions.map((q, idx) => (
                    <li key={q.id} className="rounded-lg border border-line bg-surface-low/40 p-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">
                          <span className="mr-1.5 font-semibold text-primary">Câu {q.order ?? idx + 1}.</span>
                          {q.content}
                        </p>
                        <Chip>{q.isRequired ? "Bắt buộc" : "Tùy chọn"}</Chip>
                      </div>
                      <ul className="mt-2.5 flex flex-wrap gap-2">
                        {q.options.map((opt) => (
                          <li
                            key={opt.id}
                            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-card px-2.5 py-1 text-xs"
                          >
                            <span>{opt.text}</span>
                            <span className="rounded bg-surface-low px-1.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                              {opt.score} đ
                            </span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Quy tắc tính điểm */}
              {selected.scoringRules && (
                <div>
                  <SectionLabel>
                    Quy tắc tính điểm & Ngưỡng tham khảo (Điểm tối đa: {selected.scoringRules.maxScore})
                  </SectionLabel>
                  <div className="space-y-2">
                    {selected.scoringRules.thresholds.map((t, idx) => (
                      <div key={idx} className="rounded-lg border border-line bg-surface-low/40 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{t.level}</span>
                          <Chip className="tabular-nums">
                            {t.minScore} – {t.maxScore} điểm
                          </Chip>
                        </div>
                        <p className="mt-1 text-muted-foreground">{t.description}</p>
                        {t.recommendation && (
                          <p className="mt-1 text-primary">Khuyến nghị: {t.recommendation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Lưu ý: Điểm khảo sát chỉ mang tính chất tham khảo cho buổi tham vấn, không tự động kích hoạt cảnh báo SOS.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Dialog tạo / sửa / nhân bản khảo sát */}
      <CreateSurveyDialog
        key={dialogState ? `${dialogState.mode}-${dialogState.survey?.surveyId ?? "new"}` : "closed"}
        open={dialogState !== null}
        mode={dialogState?.mode ?? "create"}
        initialSurvey={dialogState?.survey ?? null}
        onClose={() => setDialogState(null)}
        onCreated={(saved) => {
          const prevMode = dialogState?.mode ?? "create"
          setDialogState(null)
          set({ surveyId: String(saved.surveyId) })
          invalidateAll()
          const msg =
            prevMode === "edit"
              ? `Đã cập nhật bản nháp "${saved.title}" (${saved.version}).`
              : `Đã tạo bản nháp "${saved.title}" (${saved.version}). ${
                  role === "COUNSELOR"
                    ? "Bấm 'Phê duyệt bộ khảo sát' để trình Quản trị viên kích hoạt."
                    : "Đang chờ Chuyên viên tâm lý phê duyệt."
                }`
          toast.success(msg)
          setNotice({ tone: "success", text: msg })
        }}
      />

      {/* Dialog xác nhận phê duyệt */}
      <ConfirmDialog
        open={confirmApprove !== null}
        title="Phê duyệt bộ khảo sát này?"
        description={
          confirmApprove && (
            <>
              Xác nhận nội dung chuyên môn cho bộ khảo sát <b>{confirmApprove.title}</b> ({confirmApprove.version}). Sau khi phê duyệt, Quản trị viên sẽ quyết định kích hoạt phát hành cho sinh viên.
            </>
          )
        }
        confirmLabel="Xác nhận phê duyệt"
        pending={approveMutation.isPending}
        onConfirm={() => {
          if (confirmApprove) approveMutation.mutate(confirmApprove.surveyId)
        }}
        onClose={() => setConfirmApprove(null)}
      />

      {/* Dialog xác nhận kích hoạt */}
      <ConfirmDialog
        open={confirmActivate !== null}
        title="Kích hoạt bộ khảo sát phát hành duy nhất?"
        description={
          confirmActivate && (
            <>
              Sinh viên sẽ nhìn thấy và làm bài bộ khảo sát <b>{confirmActivate.title}</b> ({confirmActivate.version}).
              {currentActiveSurvey && currentActiveSurvey.surveyId !== confirmActivate.surveyId && (
                <>
                  {" "}Bộ đang hoạt động hiện tại <b>{currentActiveSurvey.title} ({currentActiveSurvey.version})</b> sẽ tự động bị tắt kích hoạt.
                </>
              )}
            </>
          )
        }
        confirmLabel="Kích hoạt ngay"
        pending={activateMutation.isPending}
        onConfirm={() => {
          if (confirmActivate) activateMutation.mutate(confirmActivate.surveyId)
        }}
        onClose={() => setConfirmActivate(null)}
      />

      {/* Dialog xác nhận tắt kích hoạt */}
      <ConfirmDialog
        open={confirmDeactivate !== null}
        title="Tắt kích hoạt bộ khảo sát này?"
        description={
          confirmDeactivate && (
            <>
              Bộ khảo sát <b>{confirmDeactivate.title}</b> ({confirmDeactivate.version}) sẽ ngừng hiển thị trên ứng dụng sinh viên cho đến khi bạn kích hoạt lại hoặc chọn một bộ khác.
            </>
          )
        }
        confirmLabel="Tắt kích hoạt"
        pending={deactivateMutation.isPending}
        onConfirm={() => {
          if (confirmDeactivate) deactivateMutation.mutate(confirmDeactivate.surveyId)
        }}
        onClose={() => setConfirmDeactivate(null)}
      />

      {/* Dialog xác nhận xóa mềm bộ khảo sát */}
      <ConfirmDialog
        open={confirmDelete !== null}
        tone="softDanger"
        title="Xóa bộ khảo sát này?"
        description={
          confirmDelete && (
            <>
              Bộ khảo sát <b>{confirmDelete.title}</b> ({confirmDelete.version}) sẽ bị ẩn khỏi danh sách quản lý (xóa mềm, dữ liệu kết quả cũ vẫn được bảo toàn).
            </>
          )
        }
        confirmLabel="Xóa bộ khảo sát"
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (confirmDelete) deleteMutation.mutate(confirmDelete.surveyId)
        }}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  )
}
