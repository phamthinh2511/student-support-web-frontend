"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { AlertCircle, CheckCircle2, Info, RefreshCw } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  SURVEY_DISCLAIMER,
  surveysApi,
  type ScoreThresholdDto,
  type SurveyDto,
  type SurveyResultDto,
  type SurveyResultStatusType,
} from "@/lib/api/surveys"
import { fullDateTimeFmt, parseApiDate } from "@/lib/format"
import type { ApiError } from "@/types"
import { buttonClass, Card, controlClass, Field, Notice, ResultCount, selectClass, useSearchParamState } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "@/components/workspace/panel"
import { listCardClass, SectionLabel } from "@/components/workspace/status"

function ResultStatusChip({ status }: { status: SurveyResultStatusType }) {
  return status === "COMPLETE" ? (
    <Chip className="bg-primary-soft text-accent-foreground">Hoàn tất</Chip>
  ) : (
    <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">Chưa đủ dữ liệu</Chip>
  )
}

function LevelBadge({
  level,
  status,
  score,
  maxScore,
  thresholds,
}: {
  level: string | null
  status: SurveyResultStatusType
  score?: number | null
  maxScore?: number | null
  thresholds?: ScoreThresholdDto[]
}) {
  if (status !== "COMPLETE" || !level) return null

  let cls = "bg-slate-100 text-slate-700 ring-1 ring-slate-200"

  if (thresholds && thresholds.length >= 2) {
    const sorted = [...thresholds].sort((a, b) => a.minScore - b.minScore)
    const idx =
      score != null
        ? sorted.findIndex((t) => score >= t.minScore && score <= t.maxScore)
        : sorted.findIndex((t) => t.level === level)
    if (idx >= 0) {
      if (idx === sorted.length - 1) cls = "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
      else if (idx === 0) cls = "bg-primary-soft text-accent-foreground"
      else cls = "bg-secondary-soft text-secondary-ink"
    }
  } else if (score != null && maxScore && maxScore > 0) {
    const ratio = score / maxScore
    if (ratio >= 0.67) cls = "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
    else if (ratio >= 0.34) cls = "bg-secondary-soft text-secondary-ink"
    else cls = "bg-primary-soft text-accent-foreground"
  }

  return <Chip className={cls}>{level}</Chip>
}

export function SurveyResultsView({ ready }: { ready: boolean }) {
  const { params, set } = useSearchParamState()
  const detailRef = useRef<HTMLElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const urlKeyword = params.get("q") ?? ""
  const surveyFilter = params.get("rsurvey") ?? ""
  const rawStatus = params.get("rstatus")
  const statusFilter: "" | SurveyResultStatusType =
    rawStatus === "COMPLETE" || rawStatus === "INCOMPLETE" ? rawStatus : ""
  const rawResultId = Number(params.get("resultId"))
  const selectedResultId = Number.isFinite(rawResultId) && rawResultId > 0 ? rawResultId : null

  const [keywordInput, setKeywordInput] = useState(urlKeyword)
  useEffect(() => {
    setKeywordInput(urlKeyword)
  }, [urlKeyword])
  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const surveysQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "list"],
    queryFn: surveysApi.listAll,
  })

  const parsedSurveyId = surveyFilter ? Number(surveyFilter) : undefined

  const resultsQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "results", { surveyId: parsedSurveyId, status: statusFilter || undefined, keyword: urlKeyword.trim() || undefined }],
    queryFn: () =>
      surveysApi.listAllResults({
        surveyId: parsedSurveyId,
        status: statusFilter || undefined,
        keyword: urlKeyword.trim() || undefined,
      }),
  })

  const results = useMemo(() => resultsQuery.data ?? [], [resultsQuery.data])

  const selectedFromList = useMemo(
    () => (selectedResultId !== null ? results.find((r) => r.resultId === selectedResultId) ?? null : null),
    [results, selectedResultId],
  )

  const studentIdForHistory = selectedFromList?.studentId ?? results[0]?.studentId ?? null
  const studentHistoryQuery = useQuery({
    enabled: ready && studentIdForHistory !== null,
    queryKey: ["surveys", "student-results", studentIdForHistory],
    queryFn: () => surveysApi.listStudentResults(studentIdForHistory!),
  })

  const selectedFromHistory = useMemo(
    () =>
      selectedResultId !== null
        ? (studentHistoryQuery.data ?? []).find((r) => r.resultId === selectedResultId) ?? null
        : null,
    [studentHistoryQuery.data, selectedResultId],
  )

  const outOfFilterQuery = useQuery({
    enabled: ready && selectedResultId !== null && !selectedFromList && !selectedFromHistory,
    queryKey: ["surveys", "result-detail", selectedResultId],
    queryFn: () => surveysApi.getResultDetail(selectedResultId!),
    retry: false,
  })

  const selected = selectedFromList ?? selectedFromHistory ?? outOfFilterQuery.data ?? results[0] ?? null
  const isOutsideFilter = Boolean(selected && !results.some((r) => r.resultId === selected.resultId))

  const matchedSurveyInList: SurveyDto | undefined = useMemo(() => {
    if (!selected) return undefined
    return (surveysQuery.data ?? []).find((s) => s.surveyId === selected.surveyId)
  }, [surveysQuery.data, selected])

  const fallbackSurveyDetailQuery = useQuery({
    enabled: ready && !!selected && !matchedSurveyInList,
    queryKey: ["surveys", "detail", selected?.surveyId],
    queryFn: () => surveysApi.getDetail(selected!.surveyId),
  })

  const surveyDef = matchedSurveyInList ?? fallbackSurveyDetailQuery.data
  const surveyDefPending = Boolean(selected && !matchedSurveyInList && fallbackSurveyDetailQuery.isPending)

  const thresholdsBySurveyId = useMemo(() => {
    const map = new Map<number, ScoreThresholdDto[]>()
    for (const s of surveysQuery.data ?? []) {
      if (s.scoringRules?.thresholds?.length) {
        map.set(s.surveyId, s.scoringRules.thresholds)
      }
    }
    return map
  }, [surveysQuery.data])

  const hasFilters = Boolean(urlKeyword.trim() || surveyFilter || statusFilter)

  const clearFilters = () => {
    clearTimeout(debounceRef.current)
    setKeywordInput("")
    set({ q: null, rsurvey: null, rstatus: null, resultId: null })
  }

  const selectResult = (id: number, shouldScroll = false) => {
    set({ resultId: String(id) })
    if (shouldScroll && typeof window !== "undefined" && window.innerWidth < 1024) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[minmax(0,1fr)_240px_200px_auto]">
          <Field id="result-keyword" label="Tìm sinh viên hoặc khảo sát">
            <input
              id="result-keyword"
              type="search"
              value={keywordInput}
              onChange={(e) => {
                const next = e.target.value
                setKeywordInput(next)
                clearTimeout(debounceRef.current)
                debounceRef.current = setTimeout(() => {
                  set({ q: next.trim() || null, resultId: null })
                }, 300)
              }}
              placeholder="MSSV, họ tên sinh viên hoặc tên bộ khảo sát…"
              className={controlClass}
            />
          </Field>
          <Field id="result-survey-filter" label="Bộ khảo sát">
            <select
              id="result-survey-filter"
              value={surveyFilter}
              onChange={(e) => set({ rsurvey: e.target.value || null, resultId: null })}
              className={selectClass}
            >
              <option value="">Tất cả bộ khảo sát</option>
              {(surveysQuery.data ?? []).map((s) => (
                <option key={s.surveyId} value={String(s.surveyId)}>
                  {s.title} ({s.version})
                </option>
              ))}
            </select>
          </Field>
          <Field id="result-status-filter" label="Trạng thái phiếu">
            <select
              id="result-status-filter"
              value={statusFilter}
              onChange={(e) => set({ rstatus: e.target.value || null, resultId: null })}
              className={selectClass}
            >
              <option value="">Tất cả</option>
              <option value="COMPLETE">Hoàn tất</option>
              <option value="INCOMPLETE">Chưa đủ dữ liệu</option>
            </select>
          </Field>
          <button
            type="button"
            onClick={() => void resultsQuery.refetch()}
            disabled={resultsQuery.isFetching}
            className={buttonClass.quiet}
          >
            <RefreshCw aria-hidden className="size-4" />
            Làm mới
          </button>
        </div>
      </Card>

      {resultsQuery.isPending ? (
        <SkeletonRows rows={3} className="h-28 rounded-xl" />
      ) : resultsQuery.isError ? (
        <div className="space-y-3">
          <Notice tone="error">
            {(resultsQuery.error as unknown as ApiError)?.message || "Không tải được danh sách kết quả khảo sát."}
          </Notice>
          <button type="button" onClick={() => void resultsQuery.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : results.length === 0 && !selected ? (
        <div className="space-y-3">
          <EmptyState
            title={
              hasFilters
                ? "Không tìm thấy phiếu khảo sát nào khớp bộ lọc hiện tại."
                : "Chưa có phiếu kết quả khảo sát nào. Bạn chỉ xem được kết quả của sinh viên có hồ sơ hỗ trợ được phân công cho bạn."
            }
          />
          {hasFilters && (
            <div className="flex justify-center">
              <button type="button" onClick={clearFilters} className={buttonClass.quiet}>
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Danh sách phiếu bên trái */}
          <section aria-label="Danh sách kết quả khảo sát sinh viên" className="flex flex-col gap-3 lg:col-span-5">
            <ResultCount
              count={results.length}
              noun="kết quả khảo sát"
              className="text-xs font-medium text-muted-foreground"
            />
            {results.map((r) => (
              <button
                key={r.resultId}
                type="button"
                onClick={() => selectResult(r.resultId, true)}
                aria-current={selected?.resultId === r.resultId ? "true" : undefined}
                className={listCardClass(selected?.resultId === r.resultId)}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-foreground" translate="no">
                      {r.studentName ?? `Sinh viên #${r.studentId}`}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground tabular-nums" translate="no">
                      {r.studentCode ?? ""}
                    </span>
                  </div>
                  <ResultStatusChip status={r.status} />
                </div>

                <p className="mt-1.5 text-xs font-medium text-foreground">
                  {r.surveyTitle ?? "Khảo sát tâm lý"}{" "}
                  {r.surveyVersion && <span className="text-muted-foreground">({r.surveyVersion})</span>}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-primary tabular-nums">
                      {r.score != null ? `${r.score} / ${r.maxScore ?? "?"} đ` : "Chưa tính điểm"}
                    </span>
                    <LevelBadge
                      level={r.level}
                      status={r.status}
                      score={r.score}
                      maxScore={r.maxScore}
                      thresholds={thresholdsBySurveyId.get(r.surveyId)}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {fullDateTimeFmt.format(parseApiDate(r.createdAt))}
                  </span>
                </div>
              </button>
            ))}
          </section>

          {/* Chi tiết kết quả bên phải */}
          {selected && (
            <ResultDetailPane
              refObj={detailRef}
              result={selected}
              surveyDef={surveyDef}
              surveyDefPending={surveyDefPending}
              isOutsideFilter={isOutsideFilter}
              onClearFilters={clearFilters}
              history={studentHistoryQuery.data ?? []}
              thresholds={surveyDef?.scoringRules?.thresholds ?? thresholdsBySurveyId.get(selected.surveyId)}
              onSelectHistory={(id) => selectResult(id, false)}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ResultDetailPane({
  refObj,
  result,
  surveyDef,
  surveyDefPending,
  isOutsideFilter,
  onClearFilters,
  history,
  thresholds,
  onSelectHistory,
}: {
  refObj: React.RefObject<HTMLElement | null>
  result: SurveyResultDto
  surveyDef: SurveyDto | undefined
  surveyDefPending: boolean
  isOutsideFilter: boolean
  onClearFilters: () => void
  history: SurveyResultDto[]
  thresholds?: ScoreThresholdDto[]
  onSelectHistory: (resultId: number) => void
}) {
  const answerByQuestionId = useMemo(() => {
    const map = new Map<string, SurveyResultDto["responses"][number]>()
    for (const item of result.responses ?? []) {
      map.set(item.questionId, item)
    }
    return map
  }, [result.responses])

  return (
    <section
      ref={refObj}
      aria-label="Chi tiết kết quả khảo sát"
      className="min-w-0 scroll-mt-20 space-y-5 rounded-xl border border-line bg-card p-6 shadow-card lg:col-span-7"
    >
      {isOutsideFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-secondary/30 bg-secondary-soft/50 px-3.5 py-2.5 text-xs text-secondary-ink">
          <span>Đang xem phiếu lịch sử ngoài bộ lọc hiện tại.</span>
          <button type="button" onClick={onClearFilters} className={buttonClass.rowQuiet}>
            Xóa bộ lọc
          </button>
        </div>
      )}

      {/* Header sinh viên */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-lg font-semibold" translate="no">
            {result.studentName ?? `Sinh viên #${result.studentId}`}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            MSSV: <span className="font-medium text-foreground tabular-nums" translate="no">{result.studentCode ?? "—"}</span>
            {" · "}
            {result.surveyTitle ?? "Khảo sát"} ({result.surveyVersion ?? "—"})
            {" · "}
            Nộp lúc <span className="tabular-nums">{fullDateTimeFmt.format(parseApiDate(result.createdAt))}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ResultStatusChip status={result.status} />
          {result.studentCode && (
            <Link
              href={`/profiles?q=${encodeURIComponent(result.studentCode)}`}
              className={buttonClass.rowQuiet}
            >
              Mở hồ sơ hỗ trợ
            </Link>
          )}
        </div>
      </div>

      {/* Điểm số & phân loại */}
      <div className="space-y-2.5 rounded-xl border border-line bg-surface-low/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Tổng điểm ghi nhận</p>
            <p className="mt-0.5 text-2xl font-semibold text-foreground tabular-nums">
              {result.score != null ? (
                <>
                  {result.score} <span className="text-sm font-normal text-muted-foreground">/ {result.maxScore ?? "?"} điểm</span>
                </>
              ) : (
                <span className="text-base text-amber-800">Chưa tính điểm (thiếu câu bắt buộc)</span>
              )}
            </p>
          </div>
          <LevelBadge
            level={result.level}
            status={result.status}
            score={result.score}
            maxScore={result.maxScore}
            thresholds={thresholds}
          />
        </div>
        {result.levelDescription && <p className="text-xs font-medium text-foreground">{result.levelDescription}</p>}
        {result.recommendation && (
          <p className="text-xs text-primary">
            <b>Định hướng hỗ trợ:</b> {result.recommendation}
          </p>
        )}
      </div>

      {/* Khuyến cáo phi chẩn đoán */}
      <div className="flex items-start gap-2.5 rounded-lg border border-secondary/30 bg-secondary-soft/50 p-3.5 text-xs leading-5 text-secondary-ink">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{result.disclaimer ?? SURVEY_DISCLAIMER}</p>
      </div>

      {/* Chi tiết từng câu trả lời */}
      <div>
        <SectionLabel>Chi tiết câu trả lời ({result.responses.length} câu đã chọn)</SectionLabel>
        {surveyDefPending ? (
          <SkeletonRows rows={3} className="h-14" />
        ) : surveyDef && surveyDef.questions.length > 0 ? (
          <ol className="space-y-2.5">
            {surveyDef.questions.map((q, idx) => {
              const ans = answerByQuestionId.get(q.id)
              const matchedOption = ans
                ? q.options.find((o) => o.id === ans.optionId) ?? q.options.find((o) => o.score === ans.score)
                : undefined
              return (
                <li key={q.id} className="rounded-lg border border-line bg-surface-low/40 p-3 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-foreground">
                      <span className="mr-1.5 font-semibold text-primary">Câu {q.order ?? idx + 1}.</span>
                      {q.content}
                    </p>
                    {ans ? (
                      <CheckCircle2 aria-hidden className="size-4 shrink-0 text-primary" />
                    ) : (
                      <AlertCircle aria-hidden className="size-4 shrink-0 text-amber-600" />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {ans ? (
                      <>
                        <span className="rounded bg-card px-2.5 py-1 font-medium text-foreground ring-1 ring-line">
                          Đã chọn: {matchedOption ? matchedOption.text : ans.optionId}
                        </span>
                        <span className="font-semibold text-primary tabular-nums">+{ans.score} điểm</span>
                      </>
                    ) : (
                      <span className="font-medium text-amber-800">
                        Chưa trả lời {q.isRequired ? "(Câu bắt buộc)" : "(Tùy chọn)"}
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <ul className="space-y-2">
            {result.responses.map((ans) => (
              <li key={ans.questionId} className="flex items-center justify-between rounded-lg border border-line bg-surface-low/40 px-3 py-2 text-xs">
                <span>
                  Câu <b>{ans.questionId}</b> · Phương án <code>{ans.optionId}</code>
                </span>
                <span className="font-semibold text-primary tabular-nums">{ans.score} điểm</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Lịch sử các lần làm khảo sát của sinh viên này */}
      {history.length > 0 && (
        <div>
          <SectionLabel>Lịch sử khảo sát của sinh viên này ({history.length} lần)</SectionLabel>
          <ol className="divide-y divide-line rounded-lg border border-line text-xs">
            {history.map((h) => {
              const isCurrent = h.resultId === result.resultId
              return (
                <li key={h.resultId}>
                  <button
                    type="button"
                    onClick={() => onSelectHistory(h.resultId)}
                    className={`flex min-h-9 w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-low ${
                      isCurrent ? "bg-primary-soft/40 font-semibold" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-muted-foreground tabular-nums">
                        {fullDateTimeFmt.format(parseApiDate(h.createdAt))}
                      </span>
                      <span className="mx-2">·</span>
                      <span className="text-foreground">
                        {h.surveyTitle ?? "Khảo sát"} ({h.surveyVersion ?? "—"})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary tabular-nums">
                        {h.score != null ? `${h.score}/${h.maxScore ?? "?"} đ` : "Chưa tính điểm"}
                      </span>
                      <ResultStatusChip status={h.status} />
                    </div>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </section>
  )
}
