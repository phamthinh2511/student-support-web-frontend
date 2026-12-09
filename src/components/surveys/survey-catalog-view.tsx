"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, ClipboardCheck, FilePlus2, Power, RefreshCw, ShieldAlert } from "lucide-react"
import { useMemo, useState } from "react"
import { surveysApi, type SurveyDto } from "@/lib/api/surveys"
import { dateFmt, dateTimeFmt } from "@/lib/format"
import type { ApiError } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, Field, Notice, ResultCount, selectClass } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "@/components/workspace/panel"
import { listCardClass, SectionLabel } from "@/components/workspace/status"
import { CreateSurveyDialog } from "./create-survey-dialog"

type StatusFilter = "ALL" | "ACTIVE" | "APPROVED" | "DRAFT"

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
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL")
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [confirmApprove, setConfirmApprove] = useState<SurveyDto | null>(null)
  const [activateOnApprove, setActivateOnApprove] = useState(false)
  const [confirmActivate, setConfirmActivate] = useState<SurveyDto | null>(null)
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null)

  const surveysQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "list"],
    queryFn: surveysApi.listAll,
  })

  const allSurveys = useMemo(() => surveysQuery.data ?? [], [surveysQuery.data])

  const counts = useMemo(() => {
    const active = allSurveys.filter((s) => s.isActiveVersion).length
    const approvedIdle = allSurveys.filter((s) => s.isApproved && !s.isActiveVersion).length
    const draft = allSurveys.filter((s) => !s.isApproved).length
    return { total: allSurveys.length, active, approvedIdle, draft }
  }, [allSurveys])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allSurveys.filter((s) => {
      if (statusFilter === "ACTIVE" && !s.isActiveVersion) return false
      if (statusFilter === "APPROVED" && (!s.isApproved || s.isActiveVersion)) return false
      if (statusFilter === "DRAFT" && s.isApproved) return false
      if (q) {
        const hay = `${s.title} ${s.version} ${s.source ?? ""}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allSurveys, search, statusFilter])

  const selected = useMemo(() => {
    if (filtered.length === 0) return null
    return filtered.find((s) => s.surveyId === selectedId) ?? filtered[0]
  }, [filtered, selectedId])

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ["surveys"] })
    void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
  }

  const approveMutation = useMutation({
    mutationFn: async ({ surveyId, alsoActivate }: { surveyId: number; alsoActivate: boolean }) => {
      const approved = await surveysApi.approve(surveyId)
      if (!alsoActivate) return { survey: approved, activated: false, activateError: null as string | null }
      try {
        const activated = await surveysApi.activate(surveyId)
        return { survey: activated, activated: true, activateError: null as string | null }
      } catch (err) {
        const apiErr = err as ApiError
        return {
          survey: approved,
          activated: false,
          activateError: apiErr?.message || "Đã phê duyệt nhưng chưa kích hoạt được phiên bản.",
        }
      }
    },
    onSuccess: ({ survey, activated, activateError }) => {
      setConfirmApprove(null)
      setSelectedId(survey.surveyId)
      invalidateAll()
      if (activateError) {
        setNotice({ tone: "info", text: `Đã phê duyệt "${survey.title}" (${survey.version}), nhưng: ${activateError}` })
      } else if (activated) {
        setNotice({
          tone: "success",
          text: `Đã phê duyệt và kích hoạt phát hành "${survey.title}" (${survey.version}) cho sinh viên trên ứng dụng di động.`,
        })
      } else {
        setNotice({
          tone: "success",
          text: `Đã phê duyệt "${survey.title}" (${survey.version}). Có thể bấm Kích hoạt khi sẵn sàng phát hành.`,
        })
      }
    },
    onError: (err: ApiError) => {
      setConfirmApprove(null)
      setNotice({ tone: "error", text: err?.message || "Không thể phê duyệt bộ khảo sát." })
    },
  })

  const activateMutation = useMutation({
    mutationFn: (surveyId: number) => surveysApi.activate(surveyId),
    onSuccess: (survey) => {
      setConfirmActivate(null)
      setSelectedId(survey.surveyId)
      invalidateAll()
      setNotice({
        tone: "success",
        text: `Đã kích hoạt phiên bản "${survey.title}" (${survey.version}). Các phiên bản cũ cùng tên đã tự động ngừng phát hành.`,
      })
    },
    onError: (err: ApiError) => {
      setConfirmActivate(null)
      setNotice({ tone: "error", text: err?.message || "Không thể kích hoạt phiên bản khảo sát." })
    },
  })

  return (
    <div className="space-y-4">
      <div aria-live="polite">{notice && <Notice tone={notice.tone}>{notice.text}</Notice>}</div>

      {/* Thống kê tổng quan */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-card p-4 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">Tổng bộ đề</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-xl border border-line bg-card p-4 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">Đang phát hành</p>
          <p className="mt-1 text-2xl font-semibold text-primary tabular-nums">{counts.active}</p>
        </div>
        <div className="rounded-xl border border-line bg-card p-4 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">Đã duyệt (chờ bật)</p>
          <p className="mt-1 text-2xl font-semibold text-secondary tabular-nums">{counts.approvedIdle}</p>
        </div>
        <div className="rounded-xl border border-line bg-card p-4 shadow-card">
          <p className="text-xs font-medium text-muted-foreground">Bản nháp chờ duyệt</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">{counts.draft}</p>
        </div>
      </div>

      {/* Thanh tìm kiếm & nút Tạo mới */}
      <Card>
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(0,1fr)_220px_auto_auto]">
          <Field id="survey-search" label="Tìm bộ khảo sát">
            <input
              id="survey-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tên khảo sát, phiên bản hoặc nguồn…"
              className={controlClass}
            />
          </Field>
          <Field id="survey-status-filter" label="Trạng thái">
            <select
              id="survey-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className={selectClass}
            >
              <option value="ALL">Tất cả</option>
              <option value="ACTIVE">Đang phát hành</option>
              <option value="APPROVED">Đã duyệt · Chờ kích hoạt</option>
              <option value="DRAFT">Bản nháp · Chờ duyệt</option>
            </select>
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
          <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass.primary}>
            <FilePlus2 aria-hidden className="size-4" />
            Tạo bộ khảo sát
          </button>
        </div>
      </Card>

      {/* Master-detail */}
      {surveysQuery.isPending ? (
        <SkeletonRows rows={3} className="h-28 rounded-xl" />
      ) : surveysQuery.isError ? (
        <Notice tone="error">
          {(surveysQuery.error as unknown as ApiError)?.message || "Không tải được danh sách bộ khảo sát."}
        </Notice>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            allSurveys.length === 0
              ? "Chưa có bộ khảo sát nào trong hệ thống. Bấm 'Tạo bộ khảo sát' để bắt đầu."
              : "Không có bộ khảo sát nào khớp bộ lọc hiện tại."
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Danh sách bên trái */}
          <section aria-label="Danh sách bộ khảo sát" className="flex flex-col gap-3 lg:col-span-5">
            {filtered.map((s) => (
              <button
                key={s.surveyId}
                type="button"
                onClick={() => setSelectedId(s.surveyId)}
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
                  {s.source ?? "Chưa ghi nguồn tham khảo"} · Tạo {dateFmt.format(new Date(s.createdAt))}
                </p>
              </button>
            ))}
            <ResultCount count={filtered.length} noun="bộ khảo sát" />
          </section>

          {/* Chi tiết bên phải */}
          {selected && (
            <section
              aria-label="Chi tiết bộ khảo sát"
              className="min-w-0 space-y-5 rounded-xl border border-line bg-card p-6 shadow-card lg:col-span-7"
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
                  <span className="font-medium text-foreground">{selected.createdByName ?? "Quản trị viên"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Thời điểm tạo: </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {dateTimeFmt.format(new Date(selected.createdAt))}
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
                    {selected.approvedAt ? dateTimeFmt.format(new Date(selected.approvedAt)) : "—"}
                  </span>
                </div>
              </div>

              {/* Khối hành động RBAC theo Quyết định thiết kế #4 */}
              <div>
                <SectionLabel>Trạng thái phê duyệt & Phát hành (FR-12)</SectionLabel>
                {!selected.isApproved ? (
                  role === "COUNSELOR" ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-xs leading-5 text-amber-900">
                        Bộ đề này đang ở trạng thái <b>Bản nháp</b> và chưa hiển thị cho sinh viên. Với vai trò Chuyên viên tâm lý, bạn có thẩm quyền thẩm định và phê duyệt nội dung chuyên môn.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActivateOnApprove(false)
                          setConfirmApprove(selected)
                        }}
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
                        <p className="font-semibold">Đang chờ Chuyên viên tâm lý phê duyệt (Quyết định thiết kế #4)</p>
                        <p className="mt-0.5">
                          Quản trị viên chỉ được phép soạn thảo bản nháp và kích hoạt phiên bản đã được duyệt. Vui lòng đăng nhập tài khoản Chuyên viên để thực hiện bước thẩm định nội dung chuyên môn.
                        </p>
                      </div>
                    </div>
                  )
                ) : !selected.isActiveVersion ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-secondary/30 bg-secondary-soft/40 p-4">
                    <p className="text-xs leading-5 text-secondary-ink">
                      Bộ khảo sát đã được chuyên viên phê duyệt. Kích hoạt để đưa phiên bản <b>{selected.version}</b> lên ứng dụng di động cho sinh viên làm bài.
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
                  <Notice tone="success">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                      Phiên bản này đang được kích hoạt phát hành chính thức cho sinh viên trên ứng dụng Android.
                    </span>
                  </Notice>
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
                            <span className="rounded bg-surface-low px-1.5 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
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
                    Lưu ý (BR-03 / US13): Điểm khảo sát chỉ mang tính chất tham khảo cho buổi tham vấn, không tự động kích hoạt cảnh báo SOS.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Dialog tạo khảo sát */}
      <CreateSurveyDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setCreateOpen(false)
          setSelectedId(created.surveyId)
          invalidateAll()
          setNotice({
            tone: "success",
            text: `Đã tạo bản nháp "${created.title}" (${created.version}). ${
              role === "COUNSELOR"
                ? "Bấm 'Phê duyệt bộ khảo sát' để đưa vào sử dụng."
                : "Đang chờ Chuyên viên tâm lý phê duyệt."
            }`,
          })
        }}
      />

      {/* Dialog xác nhận phê duyệt (CHỈ Counselor) */}
      <ConfirmDialog
        open={confirmApprove !== null}
        title="Phê duyệt bộ khảo sát này?"
        description={
          confirmApprove && (
            <>
              Xác nhận nội dung chuyên môn cho bộ khảo sát <b>{confirmApprove.title}</b> ({confirmApprove.version}). Thao tác này sẽ được ghi nhận vào nhật ký hệ thống (Audit Log).
            </>
          )
        }
        confirmLabel="Xác nhận phê duyệt"
        pending={approveMutation.isPending}
        onConfirm={() => {
          if (confirmApprove) {
            approveMutation.mutate({ surveyId: confirmApprove.surveyId, alsoActivate: activateOnApprove })
          }
        }}
        onClose={() => setConfirmApprove(null)}
      >
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface-low p-3 text-xs font-medium">
          <input
            type="checkbox"
            checked={activateOnApprove}
            onChange={(e) => setActivateOnApprove(e.target.checked)}
            className="size-4 accent-primary"
          />
          Kích hoạt phát hành ngay cho sinh viên trên ứng dụng di động sau khi phê duyệt
        </label>
      </ConfirmDialog>

      {/* Dialog xác nhận kích hoạt phiên bản */}
      <ConfirmDialog
        open={confirmActivate !== null}
        title="Kích hoạt phiên bản phát hành chính thức?"
        description={
          confirmActivate && (
            <>
              Sinh viên sẽ nhìn thấy và làm bài bộ khảo sát <b>{confirmActivate.title}</b> ({confirmActivate.version}). Các phiên bản cũ khác có cùng tên sẽ tự động ngừng phát hành.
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
    </div>
  )
}
