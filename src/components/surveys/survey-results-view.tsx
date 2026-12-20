"use client"

import { useQuery } from "@tanstack/react-query"
import { AlertCircle, CheckCircle2, Info, RefreshCw } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  SURVEY_DISCLAIMER,
  surveysApi,
  type SurveyDto,
  type SurveyResultDto,
  type SurveyResultStatusType,
} from "@/lib/api/surveys"
import { fullDateTimeFmt, parseApiDate } from "@/lib/format"
import type { ApiError } from "@/types"
import { buttonClass, Card, controlClass, Field, Notice, ResultCount, selectClass } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "@/components/workspace/panel"
import { listCardClass, SectionLabel } from "@/components/workspace/status"

function ResultStatusChip({ status }: { status: SurveyResultStatusType }) {
  return status === "COMPLETE" ? (
    <Chip className="bg-primary-soft text-accent-foreground">Hoàn tất</Chip>
  ) : (
    <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">Chưa đủ dữ liệu</Chip>
  )
}

function LevelBadge({ level, status }: { level: string | null; status: SurveyResultStatusType }) {
  if (status !== "COMPLETE" || !level) return null
  const lower = level.toLowerCase()
  const cls = lower.includes("cao") || lower.includes("chú ý") || lower.includes("cần")
    ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
    : lower.includes("nhẹ") || lower.includes("trung bình")
      ? "bg-secondary-soft text-secondary-ink"
      : "bg-primary-soft text-accent-foreground"
  return <Chip className={cls}>{level}</Chip>
}

export function SurveyResultsView({ ready }: { ready: boolean }) {
  const [keywordInput, setKeywordInput] = useState("")
  const [debouncedKeyword, setDebouncedKeyword] = useState("")
  const [surveyFilter, setSurveyFilter] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<"" | SurveyResultStatusType>("")
  const [selectedResultId, setSelectedResultId] = useState<number | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const surveysQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "list"],
    queryFn: surveysApi.listAll,
  })

  const parsedSurveyId = surveyFilter ? Number(surveyFilter) : undefined

  const resultsQuery = useQuery({
    enabled: ready,
    queryKey: ["surveys", "results", { surveyId: parsedSurveyId, status: statusFilter || undefined, keyword: debouncedKeyword || undefined }],
    queryFn: () =>
      surveysApi.listAllResults({
        surveyId: parsedSurveyId,
        status: statusFilter || undefined,
        keyword: debouncedKeyword || undefined,
      }),
  })

  const results = useMemo(() => resultsQuery.data ?? [], [resultsQuery.data])

  const selected = useMemo(() => {
    if (results.length === 0) return null
    return results.find((r) => r.resultId === selectedResultId) ?? results[0]
  }, [results, selectedResultId])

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

  const studentHistoryQuery = useQuery({
    enabled: ready && !!selected,
    queryKey: ["surveys", "student-results", selected?.studentId],
    queryFn: () => surveysApi.listStudentResults(selected!.studentId),
  })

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
                debounceRef.current = setTimeout(() => setDebouncedKeyword(next.trim()), 300)
              }}
              placeholder="MSSV, họ tên sinh viên hoặc tên bộ khảo sát…"
              className={controlClass}
            />
          </Field>
          <Field id="result-survey-filter" label="Bộ khảo sát">
            <select
              id="result-survey-filter"
              value={surveyFilter}
              onChange={(e) => setSurveyFilter(e.target.value)}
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
              onChange={(e) => setStatusFilter(e.target.value as "" | SurveyResultStatusType)}
              className={selectClass}
            >
              <option value="">Tất cả</option>
              <option value="COMPLETE">Hoàn tất (COMPLETE)</option>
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
        <Notice tone="error">
          {(resultsQuery.error as unknown as ApiError)?.message || "Không tải được danh sách kết quả khảo sát."}
        </Notice>
      ) : results.length === 0 ? (
        <EmptyState
          title="Chưa có phiếu kết quả khảo sát nào khớp bộ lọc. Bạn chỉ xem được kết quả của sinh viên có hồ sơ hỗ trợ được phân công cho bạn."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Danh sách phiếu bên trái */}
          <section aria-label="Danh sách kết quả khảo sát sinh viên" className="flex flex-col gap-3 lg:col-span-5">
            {results.map((r) => (
              <button
                key={r.resultId}
                type="button"
                onClick={() => setSelectedResultId(r.resultId)}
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
                    <LevelBadge level={r.level} status={r.status} />
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {fullDateTimeFmt.format(parseApiDate(r.createdAt))}
                  </span>
                </div>
              </button>
            ))}
            <ResultCount
              count={results.length}
              noun="kết quả khảo sát"
              className="inline-block w-fit rounded-full border border-white/15 bg-[#041d22]/55 px-3 py-1 text-xs font-medium text-teal-100/90 backdrop-blur-md print:border-0 print:bg-transparent print:p-0 print:text-muted-foreground"
            />
          </section>

          {/* Chi tiết kết quả bên phải */}
          {selected && (
            <ResultDetailPane
              result={selected}
              surveyDef={surveyDef}
              history={studentHistoryQuery.data ?? []}
              onSelectHistory={(id) => setSelectedResultId(id)}
            />
          )}
        </div>
      )}
    </div>
  )
}

function ResultDetailPane({
  result,
  surveyDef,
  history,
  onSelectHistory,
}: {
  result: SurveyResultDto
  surveyDef: SurveyDto | undefined
  history: SurveyResultDto[]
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
      aria-label="Chi tiết kết quả khảo sát"
      className="min-w-0 space-y-5 rounded-xl border border-line bg-card p-6 shadow-card lg:col-span-7"
    >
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
        <ResultStatusChip status={result.status} />
      </div>

      {/* Điểm số & phân loại */}
      <div className="rounded-xl border border-line bg-surface-low/60 p-4 space-y-2.5">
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
          <LevelBadge level={result.level} status={result.status} />
        </div>
        {result.levelDescription && <p className="text-xs font-medium text-foreground">{result.levelDescription}</p>}
        {result.recommendation && (
          <p className="text-xs text-primary">
            <b>Định hướng hỗ trợ:</b> {result.recommendation}
          </p>
        )}
      </div>

      {/* Cảnh báo y khoa bắt buộc (US13) */}
      <div className="flex items-start gap-2.5 rounded-lg border border-secondary/30 bg-secondary-soft/50 p-3.5 text-xs leading-5 text-secondary-ink">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{result.disclaimer ?? SURVEY_DISCLAIMER}</p>
      </div>

      {/* Chi tiết từng câu trả lời */}
      <div>
        <SectionLabel>Chi tiết câu trả lời ({result.responses.length} câu đã chọn)</SectionLabel>
        {surveyDef && surveyDef.questions.length > 0 ? (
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
                        Chưa trả lời {q.isRequired ? "(Câu bắt buộc — nguyên nhân INCOMPLETE)" : "(Tùy chọn)"}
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
                    className={`flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-low ${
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
