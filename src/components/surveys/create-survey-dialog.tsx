"use client"

import { Collapsible } from "@base-ui/react/collapsible"
import { useMutation } from "@tanstack/react-query"
import { ClipboardPaste, Plus, Sparkles, Trash2 } from "lucide-react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import {
  STANDARD_STRESS_SURVEY_TEMPLATE,
  surveysApi,
  type CreateSurveyPayload,
  type ScoreThresholdDto,
  type SurveyDto,
} from "@/lib/api/surveys"
import { DEFAULT_BULK_SCALE, parseBulkQuestions, parseBulkScale } from "@/lib/survey-bulk"
import { cn } from "@/lib/utils"
import type { ApiError } from "@/types"
import { buttonClass, controlClass, Field, Notice } from "@/components/common/ui"

interface DraftOption {
  key: string
  text: string
  score: string
}

interface DraftQuestion {
  key: string
  content: string
  isRequired: boolean
  options: DraftOption[]
}

interface DraftThreshold {
  key: string
  minScore: string
  maxScore: string
  level: string
  description: string
  recommendation: string
}

let seq = 0
const uid = (prefix: string) => `${prefix}_${++seq}`

function blankOption(text = "", score = 0): DraftOption {
  return { key: uid("opt"), text, score: String(score) }
}

function blankQuestion(): DraftQuestion {
  return {
    key: uid("q"),
    content: "",
    isRequired: true,
    options: [
      blankOption("Không bao giờ", 0),
      blankOption("Hiếm khi", 1),
      blankOption("Thỉnh thoảng", 2),
      blankOption("Thường xuyên", 3),
    ],
  }
}

function blankThreshold(min = 0, max = 3): DraftThreshold {
  return {
    key: uid("th"),
    minScore: String(min),
    maxScore: String(max),
    level: "",
    description: "",
    recommendation: "",
  }
}

function fromTemplate(tpl: CreateSurveyPayload) {
  return {
    title: tpl.title,
    version: tpl.version,
    source: tpl.source ?? "",
    questions: tpl.questions.map((q) => ({
      key: uid("q"),
      content: q.content,
      isRequired: q.isRequired,
      options: q.options.map((o) => ({
        key: uid("opt"),
        text: o.text,
        score: String(o.score),
      })),
    })),
    thresholds: tpl.scoringRules.thresholds.map((t) => ({
      key: uid("th"),
      minScore: String(t.minScore),
      maxScore: String(t.maxScore),
      level: t.level,
      description: t.description,
      recommendation: t.recommendation ?? "",
    })),
  }
}

function defaultDraftState() {
  return {
    title: "",
    version: "v1.0",
    source: "",
    questions: [blankQuestion()],
    thresholds: [blankThreshold(0, 1), blankThreshold(2, 3)],
  }
}

function fromSurvey(s: SurveyDto, mode: "edit" | "clone") {
  const nextVersion =
    mode === "clone"
      ? /^v?(\d+)(\.\d+)?$/i.test(s.version.trim())
        ? s.version.trim().replace(/^v?(\d+)/i, (_, maj: string) => `v${Number(maj) + 1}`)
        : `${s.version.trim()}-v2`
      : s.version
  return {
    title: s.title,
    version: nextVersion,
    source: s.source ?? "",
    questions:
      s.questions.length > 0
        ? s.questions.map((q) => ({
            key: uid("q"),
            content: q.content,
            isRequired: q.isRequired,
            options: q.options.map((o) => ({
              key: uid("opt"),
              text: o.text,
              score: String(o.score),
            })),
          }))
        : [blankQuestion()],
    thresholds:
      s.scoringRules && s.scoringRules.thresholds.length > 0
        ? s.scoringRules.thresholds.map((t) => ({
            key: uid("th"),
            minScore: String(t.minScore),
            maxScore: String(t.maxScore),
            level: t.level,
            description: t.description,
            recommendation: t.recommendation ?? "",
          }))
        : [blankThreshold(0, 1), blankThreshold(2, 3)],
  }
}

export function CreateSurveyDialog({
  open,
  mode = "create",
  initialSurvey = null,
  onClose,
  onCreated,
}: {
  open: boolean
  mode?: "create" | "edit" | "clone"
  initialSurvey?: SurveyDto | null
  onClose: () => void
  onCreated: (survey: SurveyDto) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  const [initialDraft] = useState(() =>
    (mode === "edit" || mode === "clone") && initialSurvey
      ? fromSurvey(initialSurvey, mode)
      : defaultDraftState(),
  )
  const [title, setTitle] = useState(initialDraft.title)
  const [version, setVersion] = useState(initialDraft.version)
  const [source, setSource] = useState(initialDraft.source)
  const [questions, setQuestions] = useState<DraftQuestion[]>(initialDraft.questions)
  const [thresholds, setThresholds] = useState<DraftThreshold[]>(initialDraft.thresholds)
  const [formError, setFormError] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkQuestions, setBulkQuestions] = useState("")
  const [bulkScale, setBulkScale] = useState(DEFAULT_BULK_SCALE)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  function applyReset() {
    const init = defaultDraftState()
    setTitle(init.title)
    setVersion(init.version)
    setSource(init.source)
    setQuestions(init.questions)
    setThresholds(init.thresholds)
    setFormError(null)
    setBulkOpen(false)
    setBulkQuestions("")
    setBulkScale(DEFAULT_BULK_SCALE)
  }

  function applyBulk() {
    const contents = parseBulkQuestions(bulkQuestions)
    if (contents.length === 0) {
      setFormError("Dán ít nhất 1 câu hỏi (mỗi dòng một câu).")
      return
    }
    const scale = parseBulkScale(bulkScale)
    if (typeof scale === "string") {
      setFormError(scale)
      return
    }
    const added = contents.map((content) => ({
      key: uid("q"),
      content,
      isRequired: true,
      options: scale.map((o) => blankOption(o.text, o.score)),
    }))
    // Giữ các câu đã nhập, bỏ câu trống mặc định.
    setQuestions((prev) => [...prev.filter((q) => q.content.trim()), ...added])
    setFormError(null)
    setBulkOpen(false)
    setBulkQuestions("")
  }

  function applyTemplate() {
    const tpl = fromTemplate(STANDARD_STRESS_SURVEY_TEMPLATE)
    setTitle(tpl.title)
    setVersion(tpl.version)
    setSource(tpl.source)
    setQuestions(tpl.questions)
    setThresholds(tpl.thresholds)
    setFormError(null)
  }

  function handleClose() {
    create.reset()
    applyReset()
    onClose()
  }

  const computedMaxScore = useMemo(() => {
    return questions.reduce((sum, q) => {
      const scores = q.options.map((o) => Number(o.score)).filter((n) => Number.isFinite(n))
      return sum + (scores.length ? Math.max(...scores) : 0)
    }, 0)
  }, [questions])

  const create = useMutation({
    mutationFn: (payload: CreateSurveyPayload) =>
      mode === "edit" && initialSurvey ? surveysApi.update(initialSurvey.surveyId, payload) : surveysApi.create(payload),
    onSuccess: (survey) => {
      applyReset()
      onCreated(survey)
    },
    onError: (err: ApiError) => {
      setFormError(err.message || "Không lưu được bộ khảo sát. Kiểm tra lại dữ liệu.")
    },
  })

  const isDirty = useMemo(() => {
    if (!open || create.isPending) return false
    return (
      title.trim() !== "" ||
      source.trim() !== "" ||
      version.trim() !== "v1.0" ||
      bulkQuestions.trim() !== "" ||
      questions.length > 1 ||
      questions.some((q) => q.content.trim() !== "") ||
      thresholds.length !== 2 ||
      thresholds.some(
        (t) =>
          t.level.trim() !== "" ||
          t.description.trim() !== "" ||
          t.recommendation.trim() !== "",
      )
    )
  }, [open, create.isPending, title, source, version, bulkQuestions, questions, thresholds])

  // Cảnh báo khi đóng/tải lại tab lúc đang nhập dở bộ khảo sát.
  useEffect(() => {
    if (!isDirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [isDirty])

  function updateQuestion(qKey: string, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.key === qKey ? { ...q, ...patch } : q)))
  }

  function updateOption(qKey: string, optKey: string, patch: Partial<DraftOption>) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.key === qKey
          ? { ...q, options: q.options.map((o) => (o.key === optKey ? { ...o, ...patch } : o)) }
          : q,
      ),
    )
  }

  function addOption(qKey: string) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.key === qKey ? { ...q, options: [...q.options, blankOption("", q.options.length)] } : q,
      ),
    )
  }

  function removeOption(qKey: string, optKey: string) {
    setQuestions((prev) =>
      prev.map((q) =>
        q.key === qKey && q.options.length > 2
          ? { ...q, options: q.options.filter((o) => o.key !== optKey) }
          : q,
      ),
    )
  }

  function updateThreshold(thKey: string, patch: Partial<DraftThreshold>) {
    setThresholds((prev) => prev.map((t) => (t.key === thKey ? { ...t, ...patch } : t)))
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)

    const trimmedTitle = title.trim()
    const trimmedVersion = version.trim()
    if (!trimmedTitle) {
      setFormError("Vui lòng nhập tên bộ khảo sát.")
      return
    }
    if (!trimmedVersion) {
      setFormError("Vui lòng nhập phiên bản (vd: v1.0).")
      return
    }
    if (questions.length === 0) {
      setFormError("Cần ít nhất 1 câu hỏi trong bộ khảo sát.")
      return
    }

    const builtQuestions: CreateSurveyPayload["questions"] = []
    for (let qi = 0; qi < questions.length; qi++) {
      const q = questions[qi]
      const qId = `q${qi + 1}`
      if (!q.content.trim()) {
        setFormError(`Câu hỏi số ${qi + 1} chưa có nội dung.`)
        return
      }
      if (q.options.length < 2) {
        setFormError(`Câu hỏi số ${qi + 1} cần tối thiểu 2 phương án trả lời.`)
        return
      }
      const usedIds = new Set<string>()
      const builtOpts = []
      for (let oi = 0; oi < q.options.length; oi++) {
        const opt = q.options[oi]
        if (!opt.text.trim()) {
          setFormError(`Phương án ${oi + 1} của câu hỏi ${qi + 1} chưa có nội dung.`)
          return
        }
        const scoreNum = Number(opt.score)
        if (!Number.isInteger(scoreNum) || scoreNum < 0) {
          setFormError(`Điểm của phương án "${opt.text}" phải là số nguyên >= 0.`)
          return
        }
        // Tương thích Android RemoteSurveyRepository (optionId = "${qId}_$score")
        let optionId = `${qId}_${scoreNum}`
        if (usedIds.has(optionId)) {
          optionId = `${qId}_${scoreNum}_${oi}`
        }
        usedIds.add(optionId)
        builtOpts.push({ id: optionId, text: opt.text.trim(), score: scoreNum })
      }
      builtQuestions.push({
        id: qId,
        order: qi + 1,
        content: q.content.trim(),
        isRequired: q.isRequired,
        options: builtOpts,
      })
    }

    if (thresholds.length === 0) {
      setFormError("Cần ít nhất 1 ngưỡng phân loại mức độ.")
      return
    }
    const builtThresholds: ScoreThresholdDto[] = []
    for (let ti = 0; ti < thresholds.length; ti++) {
      const th = thresholds[ti]
      const min = Number(th.minScore)
      const max = Number(th.maxScore)
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || min > max) {
        setFormError(`Ngưỡng phân loại #${ti + 1}: khoảng điểm không hợp lệ (Min <= Max và >= 0).`)
        return
      }
      if (!th.level.trim() || !th.description.trim()) {
        setFormError(`Ngưỡng phân loại #${ti + 1}: cần nhập đầy đủ tên mức độ và mô tả tham khảo.`)
        return
      }
      builtThresholds.push({
        minScore: min,
        maxScore: max,
        level: th.level.trim(),
        description: th.description.trim(),
        recommendation: th.recommendation.trim() || null,
      })
    }

    create.mutate({
      title: trimmedTitle,
      source: source.trim() || null,
      version: trimmedVersion,
      questions: builtQuestions,
      scoringRules: {
        maxScore: computedMaxScore,
        thresholds: builtThresholds,
      },
    })
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="m-auto max-h-[90dvh] w-[min(52rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              {mode === "edit"
                ? "Chỉnh sửa bản nháp khảo sát"
                : mode === "clone"
                  ? "Nhân bản sang phiên bản mới (Bản nháp)"
                  : "Tạo bộ khảo sát mới (Bản nháp)"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {mode === "edit"
                ? "Chỉ bản nháp chưa phê duyệt mới chỉnh sửa được trực tiếp. Sau khi lưu, Chuyên viên tâm lý sẽ thẩm định và phê duyệt."
                : "Phiên bản mới sẽ ở trạng thái bản nháp (chưa phê duyệt). Cần Chuyên viên phê duyệt và Quản trị viên kích hoạt (Phương án A)."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={applyTemplate} className={buttonClass.rowQuiet}>
              <Sparkles aria-hidden className="mr-1.5 size-3.5 text-primary" />
              Nạp mẫu khảo sát chuẩn (5 câu)
            </button>
            <button type="button" onClick={applyReset} className={buttonClass.rowQuiet}>
              Làm trống
            </button>
          </div>
        </div>

        <div aria-live="polite">{formError && <Notice tone="error">{formError}</Notice>}</div>

        {/* Thông tin chung */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">1. Thông tin chung</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <Field id="survey-title" label="Tên bộ khảo sát *" className="sm:col-span-8">
              <input
                id="survey-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="vd: Khảo sát sàng lọc căng thẳng học đường…"
                className={controlClass}
              />
            </Field>
            <Field id="survey-version" label="Phiên bản *" className="sm:col-span-4">
              <input
                id="survey-version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="vd: v1.0"
                className={controlClass}
              />
            </Field>
          </div>
          <Field id="survey-source" label="Nguồn / Tài liệu tham khảo (tùy chọn)">
            <input
              id="survey-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="vd: Bộ công cụ khảo sát sức khỏe tâm lý sinh viên ĐHQG-HCM"
              className={controlClass}
            />
          </Field>
        </section>

        {/* Danh sách câu hỏi */}
        <Collapsible.Root
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          render={<section className="space-y-3 border-t border-line pt-4" />}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              2. Danh sách câu hỏi ({questions.length} câu)
            </h3>
            <div className="flex flex-wrap gap-2">
              <Collapsible.Trigger className={buttonClass.rowQuiet}>
                <ClipboardPaste aria-hidden className="mr-1 size-3.5" />
                Dán nhanh câu hỏi
              </Collapsible.Trigger>
              <button
                type="button"
                onClick={() => setQuestions((prev) => [...prev, blankQuestion()])}
                className={buttonClass.rowQuiet}
              >
                <Plus aria-hidden className="mr-1 size-3.5" />
                Thêm câu hỏi
              </button>
            </div>
          </div>

          <Collapsible.Panel className="ui-collapsible-panel">
            <div className="p-1">
              <div className="space-y-3 rounded-xl border border-primary/30 bg-surface-low/60 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <Field id="bulk-questions" label="Câu hỏi (mỗi dòng một câu)" className="sm:col-span-8">
                  <textarea
                    id="bulk-questions"
                    rows={8}
                    value={bulkQuestions}
                    onChange={(e) => setBulkQuestions(e.target.value)}
                    placeholder={"1. Bạn có thấy khó tập trung khi học không?\n2. Bạn có thấy lo lắng, bồn chồn không?\n…"}
                    className={cn(controlClass, "h-auto py-2")}
                  />
                </Field>
                <Field id="bulk-scale" label="Thang trả lời chung (Nội dung = điểm)" className="sm:col-span-4">
                  <textarea
                    id="bulk-scale"
                    rows={8}
                    value={bulkScale}
                    onChange={(e) => setBulkScale(e.target.value)}
                    className={cn(controlClass, "h-auto py-2")}
                  />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                Số thứ tự đầu dòng (“1.”, “Câu 2:”) tự bỏ. Câu hỏi được thêm vào cuối danh sách, sau đó vẫn sửa từng câu được.
              </p>
              <div className="flex justify-end">
                <button type="button" onClick={applyBulk} className={buttonClass.primary}>
                  Thêm {parseBulkQuestions(bulkQuestions).length} câu hỏi
                </button>
              </div>
              </div>
            </div>
          </Collapsible.Panel>

          <div className="space-y-3">
            {questions.map((q, qi) => (
              <div key={q.key} className="rounded-xl border border-line bg-surface-low/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                    Câu hỏi #{qi + 1} (q{qi + 1})
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={q.isRequired}
                        onChange={(e) => updateQuestion(q.key, { isRequired: e.target.checked })}
                        className="size-4 accent-primary"
                      />
                      Bắt buộc trả lời
                    </label>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((x) => x.key !== q.key))}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-sos-ink hover:bg-sos-soft"
                      >
                        <Trash2 aria-hidden className="size-3.5" />
                        Xóa câu
                      </button>
                    )}
                  </div>
                </div>

                <input
                  aria-label={`Nội dung câu hỏi ${qi + 1}`}
                  value={q.content}
                  onChange={(e) => updateQuestion(q.key, { content: e.target.value })}
                  placeholder="Nhập nội dung câu hỏi khảo sát…"
                  className={controlClass}
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Phương án lựa chọn & Điểm</span>
                    <button
                      type="button"
                      onClick={() => addOption(q.key)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      + Thêm phương án
                    </button>
                  </div>
                  {q.options.map((opt, oi) => (
                    <div key={opt.key} className="grid grid-cols-12 items-center gap-2">
                      <input
                        aria-label={`Phương án ${oi + 1} câu ${qi + 1}`}
                        value={opt.text}
                        onChange={(e) => updateOption(q.key, opt.key, { text: e.target.value })}
                        placeholder={`Phương án ${oi + 1}`}
                        className={`${controlClass} col-span-8 h-9`}
                      />
                      <div className="col-span-3 flex items-center gap-1.5">
                        <input
                          aria-label={`Điểm phương án ${oi + 1} câu ${qi + 1}`}
                          type="number"
                          min={0}
                          value={opt.score}
                          onChange={(e) => updateOption(q.key, opt.key, { score: e.target.value })}
                          className={`${controlClass} h-9 tabular-nums`}
                        />
                        <span className="text-xs text-muted-foreground">đ</span>
                      </div>
                      <div className="col-span-1 flex justify-end">
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeOption(q.key, opt.key)}
                            aria-label={`Xóa phương án ${oi + 1}`}
                            className="rounded p-1.5 text-muted-foreground hover:bg-sos-soft hover:text-sos-ink"
                          >
                            <Trash2 aria-hidden className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Collapsible.Root>

        {/* Quy tắc tính điểm & Ngưỡng tham khảo */}
        <section className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                3. Quy tắc tính điểm & Ngưỡng tham khảo
              </h3>
              <p className="text-xs text-muted-foreground">
                Điểm tối đa tự tính theo câu hỏi: <b className="text-foreground tabular-nums">{computedMaxScore} điểm</b>. Chỉ dùng để tham khảo, không tự kích hoạt SOS (BR-03, US13).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setThresholds((prev) => [...prev, blankThreshold(0, computedMaxScore)])}
              className={buttonClass.rowQuiet}
            >
              <Plus aria-hidden className="mr-1 size-3.5" />
              Thêm ngưỡng
            </button>
          </div>

          <div className="space-y-2.5">
            {thresholds.map((th, ti) => (
              <div key={th.key} className="rounded-xl border border-line bg-surface-low/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground">Ngưỡng #{ti + 1}</span>
                  {thresholds.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setThresholds((prev) => prev.filter((x) => x.key !== th.key))}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-sos-ink hover:bg-sos-soft"
                    >
                      <Trash2 aria-hidden className="size-3" />
                      Xóa
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Từ điểm</label>
                    <input
                      type="number"
                      min={0}
                      value={th.minScore}
                      onChange={(e) => updateThreshold(th.key, { minScore: e.target.value })}
                      className={`${controlClass} h-9 tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Đến điểm</label>
                    <input
                      type="number"
                      min={0}
                      value={th.maxScore}
                      onChange={(e) => updateThreshold(th.key, { maxScore: e.target.value })}
                      className={`${controlClass} h-9 tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Mức độ *</label>
                    <input
                      value={th.level}
                      onChange={(e) => updateThreshold(th.key, { level: e.target.value })}
                      placeholder="vd: Căng thẳng nhẹ"
                      className={`${controlClass} h-9`}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Mô tả hiển thị *</label>
                    <input
                      value={th.description}
                      onChange={(e) => updateThreshold(th.key, { description: e.target.value })}
                      placeholder="vd: Mức độ ghi nhận..."
                      className={`${controlClass} h-9`}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Khuyến nghị cho sinh viên (tùy chọn)</label>
                  <input
                    value={th.recommendation}
                    onChange={(e) => updateThreshold(th.key, { recommendation: e.target.value })}
                    placeholder="vd: Nên chú ý nghỉ ngơi hoặc đặt lịch tham vấn..."
                    className={`${controlClass} h-9`}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={handleClose} className={buttonClass.quiet}>
            Hủy
          </button>
          <button type="submit" disabled={create.isPending} className={buttonClass.primary}>
            {create.isPending
              ? "Đang lưu…"
              : mode === "edit"
                ? "Lưu thay đổi bản nháp"
                : "Lưu bản nháp khảo sát"}
          </button>
        </div>
      </form>
    </dialog>
  )
}
