"use client"

import { Collapsible } from "@base-ui/react/collapsible"
import { useMutation } from "@tanstack/react-query"
import { ArrowDown, ArrowUp, ClipboardPaste, Plus, Sparkles, Trash2, X } from "lucide-react"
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
import { buttonClass, ConfirmDialog, controlClass, Field, Notice } from "@/components/common/ui"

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

interface DraftSnapshot {
  title: string
  version: string
  source: string
  questions: DraftQuestion[]
  thresholds: DraftThreshold[]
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

function fromTemplate(tpl: CreateSurveyPayload): DraftSnapshot {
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

function defaultDraftState(): DraftSnapshot {
  return {
    title: "",
    version: "v1.0",
    source: "",
    questions: [blankQuestion()],
    thresholds: [blankThreshold(0, 1), blankThreshold(2, 3)],
  }
}

function fromSurvey(s: SurveyDto, mode: "edit" | "clone"): DraftSnapshot {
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

function serializeDraft(d: DraftSnapshot): string {
  return JSON.stringify({
    title: d.title.trim(),
    version: d.version.trim(),
    source: d.source.trim(),
    questions: d.questions.map((q) => ({
      content: q.content.trim(),
      isRequired: q.isRequired,
      options: q.options.map((o) => ({ text: o.text.trim(), score: o.score.trim() })),
    })),
    thresholds: d.thresholds.map((t) => ({
      minScore: t.minScore.trim(),
      maxScore: t.maxScore.trim(),
      level: t.level.trim(),
      description: t.description.trim(),
      recommendation: t.recommendation.trim(),
    })),
  })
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

  const [initialDraft] = useState<DraftSnapshot>(() =>
    (mode === "edit" || mode === "clone") && initialSurvey
      ? fromSurvey(initialSurvey, mode)
      : defaultDraftState(),
  )
  const initialSerialized = useMemo(() => serializeDraft(initialDraft), [initialDraft])

  const [title, setTitle] = useState(initialDraft.title)
  const [version, setVersion] = useState(initialDraft.version)
  const [source, setSource] = useState(initialDraft.source)
  const [questions, setQuestions] = useState<DraftQuestion[]>(initialDraft.questions)
  const [thresholds, setThresholds] = useState<DraftThreshold[]>(initialDraft.thresholds)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorFieldId, setErrorFieldId] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkQuestions, setBulkQuestions] = useState("")
  const [bulkScale, setBulkScale] = useState(DEFAULT_BULK_SCALE)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [pendingConfirm, setPendingConfirm] = useState<null | "close" | "reset" | "template">(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  const parsedBulkCount = useMemo(() => parseBulkQuestions(bulkQuestions).length, [bulkQuestions])

  function applyReset() {
    const init = defaultDraftState()
    setTitle(init.title)
    setVersion(init.version)
    setSource(init.source)
    setQuestions(init.questions)
    setThresholds(init.thresholds)
    setFormError(null)
    setErrorFieldId(null)
    setBulkOpen(false)
    setBulkQuestions("")
    setBulkScale(DEFAULT_BULK_SCALE)
    setBulkError(null)
  }

  function applyBulk() {
    const contents = parseBulkQuestions(bulkQuestions)
    if (contents.length === 0) {
      setBulkError("Dán ít nhất 1 câu hỏi (mỗi dòng một câu).")
      return
    }
    const scale = parseBulkScale(bulkScale)
    if (typeof scale === "string") {
      setBulkError(scale)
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
    setBulkError(null)
    setFormError(null)
    setErrorFieldId(null)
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
    setErrorFieldId(null)
  }

  function handleClose() {
    create.reset()
    applyReset()
    onClose()
  }

  function failValidation(message: string, targetId?: string) {
    setFormError(message)
    setErrorFieldId(targetId ?? null)
    if (targetId) {
      requestAnimationFrame(() => {
        const el = document.getElementById(targetId)
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" })
          el.focus()
        }
      })
    }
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

  const currentSerialized = useMemo(
    () => serializeDraft({ title, version, source, questions, thresholds }),
    [title, version, source, questions, thresholds],
  )
  const isDirty = open && !create.isPending && (currentSerialized !== initialSerialized || bulkQuestions.trim() !== "")

  function requestClose() {
    if (create.isPending) return
    if (isDirty) setPendingConfirm("close")
    else handleClose()
  }

  function requestReset() {
    if (isDirty) setPendingConfirm("reset")
    else applyReset()
  }

  function requestTemplate() {
    if (isDirty) setPendingConfirm("template")
    else applyTemplate()
  }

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

  function moveQuestion(index: number, delta: -1 | 1) {
    setQuestions((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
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

  function addThreshold() {
    setThresholds((prev) => {
      const maxExisting = prev.reduce((acc, t) => {
        const n = Number(t.maxScore)
        return Number.isFinite(n) ? Math.max(acc, n) : acc
      }, -1)
      const nextMin = Math.min(computedMaxScore, maxExisting + 1)
      return [...prev, blankThreshold(nextMin, computedMaxScore)]
    })
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError(null)
    setErrorFieldId(null)

    const trimmedTitle = title.trim()
    const trimmedVersion = version.trim()
    if (!trimmedTitle) {
      failValidation("Vui lòng nhập tên bộ khảo sát.", "survey-title")
      return
    }
    if (!trimmedVersion) {
      failValidation("Vui lòng nhập phiên bản (vd: v1.0).", "survey-version")
      return
    }
    if (questions.length === 0) {
      failValidation("Cần ít nhất 1 câu hỏi trong bộ khảo sát.")
      return
    }

    const builtQuestions: CreateSurveyPayload["questions"] = []
    for (let qi = 0; qi < questions.length; qi++) {
      const q = questions[qi]
      const qId = `q${qi + 1}`
      if (!q.content.trim()) {
        failValidation(`Câu hỏi số ${qi + 1} chưa có nội dung.`, `q-content-${q.key}`)
        return
      }
      if (q.options.length < 2) {
        failValidation(`Câu hỏi số ${qi + 1} cần tối thiểu 2 phương án trả lời.`, `q-content-${q.key}`)
        return
      }
      const usedIds = new Set<string>()
      const builtOpts = []
      for (let oi = 0; oi < q.options.length; oi++) {
        const opt = q.options[oi]
        if (!opt.text.trim()) {
          failValidation(`Phương án ${oi + 1} của câu hỏi ${qi + 1} chưa có nội dung.`, `opt-text-${opt.key}`)
          return
        }
        const scoreNum = Number(opt.score)
        if (!Number.isInteger(scoreNum) || scoreNum < 0) {
          failValidation(`Điểm của phương án "${opt.text}" phải là số nguyên >= 0.`, `opt-score-${opt.key}`)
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
      failValidation("Cần ít nhất 1 ngưỡng phân loại mức độ.")
      return
    }
    const builtThresholds: ScoreThresholdDto[] = []
    const parsedForCheck: { key: string; index: number; min: number; max: number }[] = []
    for (let ti = 0; ti < thresholds.length; ti++) {
      const th = thresholds[ti]
      const min = Number(th.minScore)
      const max = Number(th.maxScore)
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || min > max) {
        failValidation(`Ngưỡng phân loại #${ti + 1}: khoảng điểm không hợp lệ (Min <= Max và >= 0).`, `th-${th.key}-min`)
        return
      }
      if (!th.level.trim()) {
        failValidation(`Ngưỡng phân loại #${ti + 1}: cần nhập tên mức độ.`, `th-${th.key}-level`)
        return
      }
      if (!th.description.trim()) {
        failValidation(`Ngưỡng phân loại #${ti + 1}: cần nhập mô tả hiển thị.`, `th-${th.key}-desc`)
        return
      }
      parsedForCheck.push({ key: th.key, index: ti + 1, min, max })
      builtThresholds.push({
        minScore: min,
        maxScore: max,
        level: th.level.trim(),
        description: th.description.trim(),
        recommendation: th.recommendation.trim() || null,
      })
    }

    // Kiểm tra các ngưỡng điểm phủ kín liên tục 0..computedMaxScore, không chồng lấn hoặc hở.
    const sorted = [...parsedForCheck].sort((a, b) => a.min - b.min || a.max - b.max)
    if (sorted[0].min !== 0) {
      failValidation(`Ngưỡng thấp nhất (#${sorted[0].index}) phải bắt đầu từ 0 điểm.`, `th-${sorted[0].key}-min`)
      return
    }
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const cur = sorted[i]
      if (cur.min <= prev.max) {
        failValidation(
          `Khoảng điểm bị chồng lấn giữa ngưỡng #${prev.index} (${prev.min}–${prev.max}) và #${cur.index} (${cur.min}–${cur.max}).`,
          `th-${cur.key}-min`,
        )
        return
      }
      if (cur.min > prev.max + 1) {
        failValidation(
          `Khoảng điểm bị hở giữa ${prev.max} và ${cur.min} điểm (ngưỡng #${prev.index} → #${cur.index}).`,
          `th-${cur.key}-min`,
        )
        return
      }
    }
    const last = sorted[sorted.length - 1]
    if (last.max !== computedMaxScore) {
      failValidation(
        `Ngưỡng cao nhất (#${last.index}) phải kết thúc ở ${computedMaxScore} điểm (hiện là ${last.max}).`,
        `th-${last.key}-max`,
      )
      return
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

  const confirmMeta =
    pendingConfirm === "reset"
      ? {
          title: "Làm trống toàn bộ biểu mẫu?",
          desc: "Mọi thay đổi bạn đã nhập sẽ bị xóa và quay về biểu mẫu trống ban đầu.",
          label: "Làm trống",
          action: applyReset,
        }
      : pendingConfirm === "template"
        ? {
            title: "Nạp mẫu khảo sát chuẩn?",
            desc: "Nội dung bạn đang soạn sẽ được thay thế bằng mẫu khảo sát chuẩn gồm 5 câu hỏi.",
            label: "Nạp mẫu",
            action: applyTemplate,
          }
        : {
            title: "Đóng hộp thoại mà chưa lưu?",
            desc: "Các thay đổi trong bản nháp khảo sát chưa được lưu và sẽ bị mất nếu bạn đóng bây giờ.",
            label: "Đóng và bỏ thay đổi",
            action: handleClose,
          }

  return (
    <>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onCancel={(e) => {
          e.preventDefault()
          requestClose()
        }}
        className="m-auto max-h-[90dvh] w-[min(52rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
      >
        <form noValidate onSubmit={onSubmit} className="space-y-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div className="min-w-0 flex-1">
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
                  : "Phiên bản mới sẽ ở trạng thái bản nháp (chưa phê duyệt). Cần Chuyên viên phê duyệt và Quản trị viên kích hoạt."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={requestTemplate} className={buttonClass.rowQuiet}>
                <Sparkles aria-hidden className="mr-1.5 size-3.5 text-primary" />
                Nạp mẫu khảo sát chuẩn (5 câu)
              </button>
              <button type="button" onClick={requestReset} className={buttonClass.rowQuiet}>
                Làm trống
              </button>
              <button
                type="button"
                onClick={requestClose}
                disabled={create.isPending}
                aria-label="Đóng hộp thoại"
                className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground disabled:opacity-60"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>

          <div aria-live="polite" className="empty:hidden">
            {formError && <Notice tone="error">{formError}</Notice>}
          </div>

          {/* Thông tin chung */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">1. Thông tin chung</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <Field id="survey-title" label="Tên bộ khảo sát *" className="sm:col-span-8">
                <input
                  id="survey-title"
                  value={title}
                  aria-invalid={errorFieldId === "survey-title" || undefined}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    if (errorFieldId === "survey-title") setErrorFieldId(null)
                  }}
                  placeholder="vd: Khảo sát sàng lọc căng thẳng học đường…"
                  className={controlClass}
                />
              </Field>
              <Field id="survey-version" label="Phiên bản *" className="sm:col-span-4">
                <input
                  id="survey-version"
                  value={version}
                  aria-invalid={errorFieldId === "survey-version" || undefined}
                  onChange={(e) => {
                    setVersion(e.target.value)
                    if (errorFieldId === "survey-version") setErrorFieldId(null)
                  }}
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
            onOpenChange={(next) => {
              setBulkOpen(next)
              if (!next) setBulkError(null)
            }}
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
                        onChange={(e) => {
                          setBulkQuestions(e.target.value)
                          if (bulkError) setBulkError(null)
                        }}
                        placeholder={"1. Bạn có thấy khó tập trung khi học không?\n2. Bạn có thấy lo lắng, bồn chồn không?\n…"}
                        className={cn(controlClass, "h-auto py-2")}
                      />
                    </Field>
                    <Field id="bulk-scale" label="Thang trả lời chung (Nội dung = điểm)" className="sm:col-span-4">
                      <textarea
                        id="bulk-scale"
                        rows={8}
                        value={bulkScale}
                        onChange={(e) => {
                          setBulkScale(e.target.value)
                          if (bulkError) setBulkError(null)
                        }}
                        className={cn(controlClass, "h-auto py-2")}
                      />
                    </Field>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Số thứ tự đầu dòng (“1.”, “Câu 2:”) tự bỏ. Câu hỏi được thêm vào cuối danh sách, sau đó vẫn sửa từng câu được.
                  </p>
                  {bulkError && <Notice tone="error">{bulkError}</Notice>}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={applyBulk}
                      disabled={parsedBulkCount === 0}
                      className={buttonClass.primary}
                    >
                      Thêm {parsedBulkCount} câu hỏi
                    </button>
                  </div>
                </div>
              </div>
            </Collapsible.Panel>

            <div className="space-y-3">
              {questions.map((q, qi) => (
                <div key={q.key} className="space-y-3 rounded-xl border border-line bg-surface-low/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                      Câu hỏi #{qi + 1}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="mr-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={q.isRequired}
                          onChange={(e) => updateQuestion(q.key, { isRequired: e.target.checked })}
                          className="size-4 accent-primary"
                        />
                        Bắt buộc trả lời
                      </label>
                      <button
                        type="button"
                        disabled={qi === 0}
                        onClick={() => moveQuestion(qi, -1)}
                        aria-label={`Chuyển câu hỏi ${qi + 1} lên`}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground disabled:opacity-40"
                      >
                        <ArrowUp aria-hidden className="size-4" />
                      </button>
                      <button
                        type="button"
                        disabled={qi === questions.length - 1}
                        onClick={() => moveQuestion(qi, 1)}
                        aria-label={`Chuyển câu hỏi ${qi + 1} xuống`}
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground disabled:opacity-40"
                      >
                        <ArrowDown aria-hidden className="size-4" />
                      </button>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setQuestions((prev) => prev.filter((x) => x.key !== q.key))}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
                        >
                          <Trash2 aria-hidden className="size-3.5" />
                          Xóa câu
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    id={`q-content-${q.key}`}
                    aria-label={`Nội dung câu hỏi ${qi + 1}`}
                    aria-invalid={errorFieldId === `q-content-${q.key}` || undefined}
                    value={q.content}
                    onChange={(e) => {
                      updateQuestion(q.key, { content: e.target.value })
                      if (errorFieldId === `q-content-${q.key}`) setErrorFieldId(null)
                    }}
                    placeholder="Nhập nội dung câu hỏi khảo sát…"
                    className={controlClass}
                  />

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">Phương án lựa chọn & Điểm</span>
                      <button
                        type="button"
                        onClick={() => addOption(q.key)}
                        className="inline-flex min-h-9 items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-primary-soft/50 hover:underline"
                      >
                        + Thêm phương án
                      </button>
                    </div>
                    {q.options.map((opt, oi) => (
                      <div key={opt.key} className="grid grid-cols-[minmax(0,1fr)_88px_36px] items-center gap-2">
                        <input
                          id={`opt-text-${opt.key}`}
                          aria-label={`Phương án ${oi + 1} câu ${qi + 1}`}
                          aria-invalid={errorFieldId === `opt-text-${opt.key}` || undefined}
                          value={opt.text}
                          onChange={(e) => {
                            updateOption(q.key, opt.key, { text: e.target.value })
                            if (errorFieldId === `opt-text-${opt.key}`) setErrorFieldId(null)
                          }}
                          placeholder={`Phương án ${oi + 1}`}
                          className={`${controlClass} h-9`}
                        />
                        <div className="flex items-center gap-1">
                          <input
                            id={`opt-score-${opt.key}`}
                            aria-label={`Điểm phương án ${oi + 1} câu ${qi + 1}`}
                            aria-invalid={errorFieldId === `opt-score-${opt.key}` || undefined}
                            type="number"
                            min={0}
                            value={opt.score}
                            onChange={(e) => {
                              updateOption(q.key, opt.key, { score: e.target.value })
                              if (errorFieldId === `opt-score-${opt.key}`) setErrorFieldId(null)
                            }}
                            className={`${controlClass} h-9 px-2 tabular-nums`}
                          />
                          <span className="text-xs text-muted-foreground">đ</span>
                        </div>
                        <div className="flex justify-end">
                          {q.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeOption(q.key, opt.key)}
                              aria-label={`Xóa phương án ${oi + 1} câu ${qi + 1}`}
                              className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-700"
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
                  Điểm tối đa tự tính theo câu hỏi: <b className="text-foreground tabular-nums">{computedMaxScore} điểm</b>. Các ngưỡng cần phủ kín liên tục từ 0 đến {computedMaxScore} điểm, không chồng lấn. Chỉ dùng để tham khảo, không tự kích hoạt SOS.
                </p>
              </div>
              <button
                type="button"
                onClick={addThreshold}
                className={buttonClass.rowQuiet}
              >
                <Plus aria-hidden className="mr-1 size-3.5" />
                Thêm ngưỡng
              </button>
            </div>

            <div className="space-y-2.5">
              {thresholds.map((th, ti) => {
                const minId = `th-${th.key}-min`
                const maxId = `th-${th.key}-max`
                const levelId = `th-${th.key}-level`
                const descId = `th-${th.key}-desc`
                const recId = `th-${th.key}-rec`
                return (
                  <div key={th.key} className="space-y-2.5 rounded-xl border border-line bg-surface-low/40 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">Ngưỡng #{ti + 1}</span>
                      {thresholds.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setThresholds((prev) => prev.filter((x) => x.key !== th.key))}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
                        >
                          <Trash2 aria-hidden className="size-3.5" />
                          Xóa
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-2">
                        <label htmlFor={minId} className="mb-1 block text-xs font-medium text-muted-foreground">
                          Từ điểm
                        </label>
                        <input
                          id={minId}
                          type="number"
                          min={0}
                          aria-invalid={errorFieldId === minId || undefined}
                          value={th.minScore}
                          onChange={(e) => {
                            updateThreshold(th.key, { minScore: e.target.value })
                            if (errorFieldId === minId) setErrorFieldId(null)
                          }}
                          className={`${controlClass} h-9 tabular-nums`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={maxId} className="mb-1 block text-xs font-medium text-muted-foreground">
                          Đến điểm
                        </label>
                        <input
                          id={maxId}
                          type="number"
                          min={0}
                          aria-invalid={errorFieldId === maxId || undefined}
                          value={th.maxScore}
                          onChange={(e) => {
                            updateThreshold(th.key, { maxScore: e.target.value })
                            if (errorFieldId === maxId) setErrorFieldId(null)
                          }}
                          className={`${controlClass} h-9 tabular-nums`}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label htmlFor={levelId} className="mb-1 block text-xs font-medium text-muted-foreground">
                          Mức độ *
                        </label>
                        <input
                          id={levelId}
                          aria-invalid={errorFieldId === levelId || undefined}
                          value={th.level}
                          onChange={(e) => {
                            updateThreshold(th.key, { level: e.target.value })
                            if (errorFieldId === levelId) setErrorFieldId(null)
                          }}
                          placeholder="vd: Căng thẳng nhẹ"
                          className={`${controlClass} h-9`}
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label htmlFor={descId} className="mb-1 block text-xs font-medium text-muted-foreground">
                          Mô tả hiển thị *
                        </label>
                        <input
                          id={descId}
                          aria-invalid={errorFieldId === descId || undefined}
                          value={th.description}
                          onChange={(e) => {
                            updateThreshold(th.key, { description: e.target.value })
                            if (errorFieldId === descId) setErrorFieldId(null)
                          }}
                          placeholder="vd: Mức độ ghi nhận..."
                          className={`${controlClass} h-9`}
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor={recId} className="mb-1 block text-xs font-medium text-muted-foreground">
                        Khuyến nghị cho sinh viên (tùy chọn)
                      </label>
                      <input
                        id={recId}
                        value={th.recommendation}
                        onChange={(e) => updateThreshold(th.key, { recommendation: e.target.value })}
                        placeholder="vd: Nên chú ý nghỉ ngơi hoặc đặt lịch tham vấn..."
                        className={`${controlClass} h-9`}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {formError && (
            <div aria-live="polite">
              <Notice tone="error">{formError}</Notice>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={requestClose} disabled={create.isPending} className={buttonClass.quiet}>
              Hủy
            </button>
            <button
              type="submit"
              disabled={create.isPending}
              aria-busy={create.isPending || undefined}
              className={buttonClass.primary}
            >
              {create.isPending
                ? "Đang lưu…"
                : mode === "edit"
                  ? "Lưu thay đổi bản nháp"
                  : "Lưu bản nháp khảo sát"}
            </button>
          </div>
        </form>
      </dialog>

      <ConfirmDialog
        open={pendingConfirm !== null}
        tone="softDanger"
        title={confirmMeta.title}
        description={confirmMeta.desc}
        confirmLabel={confirmMeta.label}
        onConfirm={() => {
          const fn = confirmMeta.action
          setPendingConfirm(null)
          fn()
        }}
        onClose={() => setPendingConfirm(null)}
      />
    </>
  )
}
