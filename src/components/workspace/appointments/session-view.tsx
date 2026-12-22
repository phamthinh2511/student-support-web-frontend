"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, CalendarCheck, ChevronDown } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { dateFmt, dateTimeFmt, hhmm, parseApiDate, slotLabel, toISODate, toLocalDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  COUNSELOR_APPOINTMENTS_QUERY_KEY,
  COUNSELOR_SCHEDULE_QUERY_KEY,
  COUNSELOR_SESSION_QUERY_KEY,
  counselorAppointmentsApi,
  type AvailabilitySlotDto,
  type SaveSessionPayload,
  type SessionWorkspace,
} from "@/lib/api/appointments"
import { COUNSELOR_PROFILE_DETAIL_KEY, COUNSELOR_PROFILES_QUERY_KEY } from "@/lib/api/support-profiles"
import type { ApiError, ID } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, selectClass } from "@/components/common/ui"
import { Chip, SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const FOLLOW_UP_OPTIONS = [
  "Hẹn lại buổi tham vấn tiếp theo",
  "Liên hệ lại theo dõi từ xa",
  "Chuyển chuyên môn / giới thiệu đơn vị khác",
  "Kết thúc theo dõi (đã ổn định)",
] as const

const FOLLOW_UP_OTHER = "__OTHER__"

const FIELD_ORDER = [
  "sessionStart",
  "sessionEnd",
  "content",
  "assessment",
  "sharedInstructions",
  "followUpPlan",
  "nextAvailabilityId",
] as const

type FieldKey = (typeof FIELD_ORDER)[number]

interface SessionDraft {
  sessionStart: string
  sessionEnd: string
  content: string
  assessment: string
  sharedInstructions: string
  planOption: string
  customPlan: string
  nextAvailabilityId: string
}

function draftStorageKey(appointmentId: ID) {
  return `se100:session-draft:${appointmentId}`
}

function readDraft(appointmentId: ID): Partial<SessionDraft> | null {
  try {
    const raw = window.sessionStorage.getItem(draftStorageKey(appointmentId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return null
    return parsed as Partial<SessionDraft>
  } catch {
    return null
  }
}

function writeDraft(appointmentId: ID, draft: SessionDraft) {
  try {
    window.sessionStorage.setItem(draftStorageKey(appointmentId), JSON.stringify(draft))
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage (ẩn danh / hết dung lượng).
  }
}

function clearDraft(appointmentId: ID) {
  try {
    window.sessionStorage.removeItem(draftStorageKey(appointmentId))
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage.
  }
}

function planToControls(latestPlan: string | null | undefined): { planOption: string; customPlan: string } {
  const trimmed = latestPlan?.trim() ?? ""
  if (!trimmed) return { planOption: "", customPlan: "" }
  if ((FOLLOW_UP_OPTIONS as readonly string[]).includes(trimmed)) {
    return { planOption: trimmed, customPlan: "" }
  }
  return { planOption: FOLLOW_UP_OTHER, customPlan: trimmed }
}

function baseDraftFromWorkspace(ws: SessionWorkspace): SessionDraft {
  const latest = ws.session?.latest
  const { planOption, customPlan } = planToControls(ws.latestPlan)
  return {
    sessionStart: hhmm(ws.session?.sessionTime ?? ws.appointment.startTime),
    sessionEnd: hhmm(ws.appointment.endTime),
    content: latest?.content ?? "",
    assessment: latest?.assessment ?? "",
    sharedInstructions: latest?.sharedInstructions ?? "",
    planOption,
    customPlan,
    nextAvailabilityId: "",
  }
}

function draftsEqual(a: SessionDraft, b: SessionDraft): boolean {
  return (
    a.sessionStart === b.sessionStart &&
    a.sessionEnd === b.sessionEnd &&
    a.content === b.content &&
    a.assessment === b.assessment &&
    a.sharedInstructions === b.sharedInstructions &&
    a.planOption === b.planOption &&
    a.customPlan === b.customPlan &&
    a.nextAvailabilityId === b.nextAvailabilityId
  )
}

function groupSlotsByDate(slots: AvailabilitySlotDto[]): [string, AvailabilitySlotDto[]][] {
  const map = new Map<string, AvailabilitySlotDto[]>()
  for (const s of slots) {
    const key = dateFmt.format(parseApiDate(s.startTime))
    const list = map.get(key)
    if (list) list.push(s)
    else map.set(key, [s])
  }
  return [...map.entries()]
}

const textareaClass = cn(controlClass, "h-auto min-h-24 py-2.5")

export function SessionView() {
  const ready = useCounselorReady()
  const router = useRouter()
  const appointmentId: ID = Number(useParams<{ id: string }>().id)
  const validId = Number.isFinite(appointmentId) && appointmentId > 0
  const [dirty, setDirty] = useState(false)
  const [leaveHref, setLeaveHref] = useState<string | null>(null)

  const query = useQuery({
    enabled: ready && validId,
    queryKey: COUNSELOR_SESSION_QUERY_KEY(appointmentId),
    queryFn: () => counselorAppointmentsApi.getSessionWorkspace(appointmentId),
  })

  function requestLeave(href: string) {
    if (dirty && query.data?.canEdit) setLeaveHref(href)
    else router.push(href)
  }

  return (
    <>
      <Link
        href="/appointments"
        onClick={(e) => {
          if (dirty && query.data?.canEdit) {
            e.preventDefault()
            setLeaveHref("/appointments")
          }
        }}
        className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Lịch hẹn
      </Link>
      <PageHeader title="Ghi phiên tham vấn" />
      {!validId ? (
        <div className="space-y-3">
          <Notice tone="error">Mã lịch hẹn không hợp lệ.</Notice>
          <Link href="/appointments" className={buttonClass.quiet}>
            Quay về danh sách lịch hẹn
          </Link>
        </div>
      ) : query.isError ? (
        <div className="space-y-3">
          <Notice tone="error">{(query.error as unknown as ApiError)?.message ?? "Không tải được dữ liệu phiên tham vấn."}</Notice>
          <button type="button" onClick={() => void query.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : !query.data ? (
        <SkeletonRows rows={3} className="h-40 rounded-xl" />
      ) : (
        <SessionForm
          key={query.data.appointment.appointmentId}
          ws={query.data}
          onDirtyChange={setDirty}
          onRequestLeave={requestLeave}
        />
      )}

      <ConfirmDialog
        open={leaveHref !== null}
        tone="softDanger"
        title="Rời trang mà chưa lưu ghi chú?"
        description="Ghi chú phiên tham vấn bạn vừa chỉnh sửa chưa được lưu thành phiên bản mới. Bản nháp tạm vẫn được giữ trong phiên làm việc hiện tại."
        confirmLabel="Rời trang"
        onConfirm={() => {
          const target = leaveHref
          setLeaveHref(null)
          if (target) router.push(target)
        }}
        onClose={() => setLeaveHref(null)}
      />
    </>
  )
}

function SessionForm({
  ws,
  onDirtyChange,
  onRequestLeave,
}: {
  ws: SessionWorkspace
  onDirtyChange: (dirty: boolean) => void
  onRequestLeave: (href: string) => void
}) {
  const qc = useQueryClient()
  const formRef = useRef<HTMLFormElement>(null)
  const { appointment: a, session, canEdit } = ws
  const date = toISODate(parseApiDate(a.startTime))

  const [baseDraft, setBaseDraft] = useState<SessionDraft>(() => baseDraftFromWorkspace(ws))
  const [initialState] = useState<{ draft: SessionDraft; restored: boolean }>(() => {
    const base = baseDraftFromWorkspace(ws)
    if (!canEdit) return { draft: base, restored: false }
    const saved = readDraft(a.appointmentId)
    if (!saved) return { draft: base, restored: false }
    const merged: SessionDraft = {
      sessionStart: typeof saved.sessionStart === "string" ? saved.sessionStart : base.sessionStart,
      sessionEnd: typeof saved.sessionEnd === "string" ? saved.sessionEnd : base.sessionEnd,
      content: typeof saved.content === "string" ? saved.content : base.content,
      assessment: typeof saved.assessment === "string" ? saved.assessment : base.assessment,
      sharedInstructions: typeof saved.sharedInstructions === "string" ? saved.sharedInstructions : base.sharedInstructions,
      planOption: typeof saved.planOption === "string" ? saved.planOption : base.planOption,
      customPlan: typeof saved.customPlan === "string" ? saved.customPlan : base.customPlan,
      nextAvailabilityId: typeof saved.nextAvailabilityId === "string" ? saved.nextAvailabilityId : base.nextAvailabilityId,
    }
    return { draft: merged, restored: !draftsEqual(merged, base) }
  })

  const [draft, setDraft] = useState<SessionDraft>(initialState.draft)
  const [restoredDraft, setRestoredDraft] = useState(initialState.restored)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [unmappedErrors, setUnmappedErrors] = useState<string[]>([])

  const dirty = useMemo(() => canEdit && !draftsEqual(draft, baseDraft), [canEdit, draft, baseDraft])

  useEffect(() => {
    onDirtyChange(dirty)
    return () => onDirtyChange(false)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    if (!canEdit) return
    if (dirty) writeDraft(a.appointmentId, draft)
    else clearDraft(a.appointmentId)
  }, [canEdit, dirty, draft, a.appointmentId])

  const openSlotsQuery = useQuery({
    enabled: canEdit,
    queryKey: ["counselor-open-slots-30d"],
    queryFn: () => counselorAppointmentsApi.listUpcomingOpenSlots(30),
  })

  const groupedSlots = useMemo(() => groupSlotsByDate(openSlotsQuery.data ?? []), [openSlotsQuery.data])
  const effectiveFollowUpPlan = draft.planOption === FOLLOW_UP_OTHER ? draft.customPlan.trim() : draft.planOption

  function focusField(field: FieldKey) {
    const selector = field === "followUpPlan" ? '[name="followUpPlanOption"], [name="customFollowUpPlan"]' : `[name="${field}"]`
    const el = formRef.current?.querySelector<HTMLElement>(selector)
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      el.focus()
    }
  }

  const save = useMutation<SessionWorkspace, ApiError, SaveSessionPayload>({
    mutationFn: (req) => counselorAppointmentsApi.saveSession(a.appointmentId, req),
    onSuccess: (next) => {
      clearDraft(a.appointmentId)
      const nextBase = baseDraftFromWorkspace(next)
      setBaseDraft(nextBase)
      setDraft(nextBase)
      setRestoredDraft(false)
      setErrors({})
      setUnmappedErrors([])
      qc.setQueryData(COUNSELOR_SESSION_QUERY_KEY(a.appointmentId), next)
      void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: ["counselor-open-slots-30d"] })
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      if (next.appointment.profileId) {
        void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILE_DETAIL_KEY(next.appointment.profileId) })
      }
      void qc.invalidateQueries({ queryKey: ["profile"] })
    },
    onError: (err) => {
      const nextErrors: Partial<Record<FieldKey, string>> = {}
      const extra: string[] = []
      const allowed = new Set<string>(FIELD_ORDER)
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) {
        const msg = v[0]
        if (!msg) continue
        if (allowed.has(k)) nextErrors[k as FieldKey] = msg
        else extra.push(msg)
      }
      setErrors(nextErrors)
      setUnmappedErrors(extra)
      const first = FIELD_ORDER.find((k) => nextErrors[k])
      if (first) focusField(first)
    },
  })

  // Cảnh báo khi đóng/tải lại tab lúc chưa lưu ghi chú phiên tham vấn.
  useEffect(() => {
    if (!canEdit || !dirty || save.isPending) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [canEdit, dirty, save.isPending])

  function updateField<K extends keyof SessionDraft>(key: K, value: SessionDraft[K], errorKey?: FieldKey) {
    if (save.data || save.error) save.reset()
    setDraft((prev) => ({ ...prev, [key]: value }))
    if (errorKey) {
      setErrors((prev) => {
        if (!prev[errorKey]) return prev
        const next = { ...prev }
        delete next[errorKey]
        return next
      })
    }
    if (unmappedErrors.length > 0) setUnmappedErrors([])
  }

  function discardRestoredDraft() {
    clearDraft(a.appointmentId)
    setDraft(baseDraft)
    setRestoredDraft(false)
    setErrors({})
    setUnmappedErrors([])
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const nextErrors: Partial<Record<FieldKey, string>> = {}
    if (!draft.content.trim()) {
      nextErrors.content = "Vui lòng nhập nội dung chính của buổi tham vấn."
    }
    if (draft.sessionStart && draft.sessionEnd && draft.sessionEnd <= draft.sessionStart) {
      nextErrors.sessionEnd = "Giờ kết thúc phải sau giờ bắt đầu."
    }
    if (draft.planOption === FOLLOW_UP_OTHER && !draft.customPlan.trim()) {
      nextErrors.followUpPlan = "Vui lòng nhập kế hoạch theo dõi cụ thể."
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setUnmappedErrors([])
      const first = FIELD_ORDER.find((k) => nextErrors[k])
      if (first) focusField(first)
      return
    }

    setErrors({})
    setUnmappedErrors([])
    const selectedSlotId = draft.nextAvailabilityId ? Number(draft.nextAvailabilityId) : null
    save.mutate({
      sessionStart: draft.sessionStart ? toLocalDateTime(date, draft.sessionStart) : null,
      sessionEnd: draft.sessionEnd ? toLocalDateTime(date, draft.sessionEnd) : null,
      content: draft.content,
      assessment: draft.assessment,
      sharedInstructions: draft.sharedInstructions,
      followUpPlan: effectiveFollowUpPlan,
      nextAppointmentDate: null,
      nextAvailabilityId: selectedSlotId,
    })
  }

  const performerName = canEdit ? "Bạn" : (a.substitute?.fullName ?? a.counselor.fullName)
  const hasMappedErrors = Object.keys(errors).length > 0
  const showGeneralError = Boolean(save.error && (!hasMappedErrors || unmappedErrors.length > 0))

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-8">
        <div className="mb-5 space-y-2 rounded-xl border border-line bg-surface-low/60 p-3.5 text-[13px] text-muted-foreground">
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span>
              Sinh viên:{" "}
              <b className="text-foreground" translate="no">
                {a.student.fullName}
              </b>
              {a.student.studentCode && (
                <span className="tabular-nums" translate="no">
                  {" "}· {a.student.studentCode}
                </span>
              )}
            </span>
            <span>
              Lịch hẹn: <b className="text-foreground tabular-nums">{slotLabel(a.startTime)}</b>
            </span>
            <span>
              Người thực hiện: <b className="text-foreground">{performerName}</b>
              {a.isSubstituteForMe && ` (tham vấn thay ${a.counselor.fullName})`}
            </span>
          </p>
          {(a.location || a.reason || a.profileId) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {a.location && (
                  <span>
                    Địa điểm: <b className="text-foreground">{a.location}</b>
                  </span>
                )}
                {a.reason && (
                  <span>
                    Lý do đặt lịch: <b className="text-foreground">{a.reason}</b>
                  </span>
                )}
              </div>
              {a.profileId && (
                <Link href={`/profiles?id=${a.profileId}`} className="font-semibold text-primary hover:underline">
                  Mở hồ sơ hỗ trợ
                </Link>
              )}
            </div>
          )}
        </div>

        {restoredDraft && canEdit && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-secondary/30 bg-secondary-soft/50 px-3.5 py-2.5 text-xs text-secondary-ink">
            <span>Đã khôi phục bản nháp chưa lưu từ phiên làm việc trước.</span>
            <button type="button" onClick={discardRestoredDraft} className={buttonClass.rowQuiet}>
              Bỏ bản nháp
            </button>
          </div>
        )}

        {!canEdit && (
          <div className="mb-5">
            <Notice tone="info">Chỉ người thực hiện buổi được sửa ghi chú của buổi đó. Bạn đang xem bản hiện hành.</Notice>
          </div>
        )}

        <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-5">
          <fieldset disabled={!canEdit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="s-start" label="Bắt đầu" error={errors.sessionStart}>
                <input
                  {...describedBy("s-start", errors.sessionStart)}
                  name="sessionStart"
                  type="time"
                  value={draft.sessionStart}
                  onChange={(e) => updateField("sessionStart", e.target.value, "sessionStart")}
                  className={controlClass}
                />
              </Field>
              <Field id="s-end" label="Kết thúc" error={errors.sessionEnd}>
                <input
                  {...describedBy("s-end", errors.sessionEnd)}
                  name="sessionEnd"
                  type="time"
                  value={draft.sessionEnd}
                  onChange={(e) => updateField("sessionEnd", e.target.value, "sessionEnd")}
                  className={controlClass}
                />
              </Field>
            </div>

            <NoteBlock id="s-content" title="Nội dung cần thiết *" visibility="private" error={errors.content}>
              <textarea
                {...describedBy("s-content", errors.content)}
                name="content"
                value={draft.content}
                onChange={(e) => updateField("content", e.target.value, "content")}
                placeholder="Các vấn đề chính đã trao đổi…"
                className={textareaClass}
              />
            </NoteBlock>

            <NoteBlock id="s-assessment" title="Nhận định chuyên môn" visibility="private" error={errors.assessment}>
              <textarea
                {...describedBy("s-assessment", errors.assessment)}
                name="assessment"
                value={draft.assessment}
                onChange={(e) => updateField("assessment", e.target.value, "assessment")}
                placeholder="Ghi chú chuyên môn – sinh viên và người liên hệ không xem được…"
                className={textareaClass}
              />
            </NoteBlock>

            <NoteBlock
              id="s-shared"
              title="Hướng dẫn chia sẻ"
              visibility="shared"
              hint="Sinh viên sẽ nhìn thấy trực tiếp nội dung này trên ứng dụng."
              error={errors.sharedInstructions}
            >
              <textarea
                {...describedBy("s-shared", errors.sharedInstructions, "Sinh viên sẽ nhìn thấy trực tiếp nội dung này trên ứng dụng.")}
                name="sharedInstructions"
                value={draft.sharedInstructions}
                onChange={(e) => updateField("sharedInstructions", e.target.value, "sharedInstructions")}
                placeholder="Lời khuyên, bài tập cho sinh viên…"
                className={textareaClass}
              />
            </NoteBlock>

            <div className="space-y-4 rounded-xl border border-line bg-surface-low/50 p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  id="s-plan"
                  label="Kế hoạch theo dõi"
                  error={draft.planOption !== FOLLOW_UP_OTHER ? errors.followUpPlan : undefined}
                  hint={ws.latestPlan ? `Đang lưu: ${ws.latestPlan}` : undefined}
                >
                  <select
                    {...describedBy("s-plan", draft.planOption !== FOLLOW_UP_OTHER ? errors.followUpPlan : undefined, ws.latestPlan ?? undefined)}
                    name="followUpPlanOption"
                    value={draft.planOption}
                    onChange={(e) => updateField("planOption", e.target.value, "followUpPlan")}
                    className={selectClass}
                  >
                    <option value="">-- Giữ nguyên / Chưa chọn --</option>
                    {FOLLOW_UP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value={FOLLOW_UP_OTHER}>Khác (nhập cụ thể)</option>
                  </select>
                </Field>

                <Field
                  id="s-next-slot"
                  label="Đặt lịch hẹn tiếp theo (từ suất trống)"
                  error={errors.nextAvailabilityId}
                  hint="Tự động tạo lịch hẹn đã xác nhận và gửi thông báo cho sinh viên."
                >
                  <select
                    {...describedBy("s-next-slot", errors.nextAvailabilityId, "Tự động tạo lịch hẹn đã xác nhận và gửi thông báo cho sinh viên.")}
                    name="nextAvailabilityId"
                    value={draft.nextAvailabilityId}
                    disabled={!canEdit || openSlotsQuery.isPending}
                    onChange={(e) => updateField("nextAvailabilityId", e.target.value, "nextAvailabilityId")}
                    className={selectClass}
                  >
                    <option value="">
                      {openSlotsQuery.isPending ? "Đang tải suất trống…" : "-- Không đặt lịch hẹn mới --"}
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
                  {canEdit && openSlotsQuery.isError ? (
                    <div className="mt-2 space-y-2">
                      <Notice tone="error">Không tải được danh sách suất trống trong 30 ngày tới.</Notice>
                      <button type="button" onClick={() => void openSlotsQuery.refetch()} className={buttonClass.rowQuiet}>
                        Thử lại
                      </button>
                    </div>
                  ) : (
                    canEdit &&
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
              </div>

              {draft.planOption === FOLLOW_UP_OTHER && (
                <Field id="s-plan-custom" label="Ghi chú kế hoạch theo dõi khác *" error={errors.followUpPlan}>
                  <input
                    {...describedBy("s-plan-custom", errors.followUpPlan)}
                    name="customFollowUpPlan"
                    value={draft.customPlan}
                    onChange={(e) => updateField("customPlan", e.target.value, "followUpPlan")}
                    placeholder="Nhập hướng theo dõi cụ thể…"
                    className={controlClass}
                  />
                </Field>
              )}

              {ws.followUpAppointment && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary-soft/60 px-3.5 py-2.5 text-xs text-accent-foreground">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <CalendarCheck aria-hidden className="size-4 shrink-0 text-primary" />
                    Đã đặt lịch hẹn tiếp theo (đã xác nhận):{" "}
                    <b className="tabular-nums">{slotLabel(ws.followUpAppointment.startTime)}</b>
                    {ws.followUpAppointment.location ? ` · ${ws.followUpAppointment.location}` : ""}
                  </span>
                  <Link href="/appointments" className="font-semibold text-primary hover:underline">
                    Xem danh sách lịch hẹn
                  </Link>
                </div>
              )}
            </div>
          </fieldset>

          <div aria-live="polite" className="empty:hidden">
            {showGeneralError ? (
              <Notice tone="error">
                {unmappedErrors.length > 0 ? unmappedErrors.join(" ") : save.error?.message}
              </Notice>
            ) : (
              !dirty &&
              save.data?.session?.latest && (
                <Notice tone="success">
                  Đã lưu phiên bản {save.data.session.latest.version}. Bản cũ vẫn được giữ trong lịch sử.
                </Notice>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canEdit && (
              <button
                type="submit"
                disabled={save.isPending}
                aria-busy={save.isPending || undefined}
                className={buttonClass.primary}
              >
                {save.isPending ? "Đang lưu…" : session ? "Lưu phiên bản mới" : "Lưu phiên"}
              </button>
            )}
            <button type="button" onClick={() => onRequestLeave("/appointments")} className={buttonClass.quiet}>
              {canEdit ? "Hủy" : "Quay lại"}
            </button>
            {canEdit && dirty && (
              <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">Có thay đổi chưa lưu</Chip>
            )}
          </div>
        </form>
      </Card>

      <Card title="Lịch sử chỉnh sửa" className="lg:col-span-4">
        <p className="mb-4 text-xs text-muted-foreground">
          Mỗi lần sửa tạo phiên bản mới, không ghi đè bản cũ. Bấm vào từng phiên bản để xem lại nội dung đã ghi.
        </p>
        {session ? (
          <ol className="divide-y divide-line border-t border-line">
            {[...session.versions].reverse().map((v) => {
              const isLatest = v.versionId === session.latest.versionId
              return (
                <li key={v.versionId} className="py-2">
                  <details className="group">
                    <summary className="flex min-h-9 cursor-pointer list-none items-start justify-between gap-2 rounded-md px-1 py-1.5 transition-colors hover:bg-surface-low">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold">
                          Phiên bản {v.version}
                          {isLatest && <span className="font-normal text-muted-foreground"> (hiện hành)</span>}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {v.editor.fullName} · {dateTimeFmt.format(parseApiDate(v.editedAt))}
                        </p>
                      </div>
                      <ChevronDown
                        aria-hidden
                        className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                      />
                    </summary>
                    <div className="mt-2 space-y-2 rounded-lg border border-line bg-surface-low/50 p-3 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">Nội dung chính</p>
                        <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{v.content || "Không có"}</p>
                      </div>
                      {v.assessment && (
                        <div>
                          <p className="font-semibold text-foreground">Nhận định chuyên môn</p>
                          <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{v.assessment}</p>
                        </div>
                      )}
                      {v.sharedInstructions && (
                        <div className="border-t border-line pt-2">
                          <p className="font-semibold text-secondary-ink">Hướng dẫn chia sẻ</p>
                          <p className="mt-0.5 whitespace-pre-line text-foreground">{v.sharedInstructions}</p>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="border-t border-line pt-3 text-[13px] text-muted-foreground">Chưa có phiên bản nào. Lưu lần đầu sẽ tạo phiên bản 1.</p>
        )}
      </Card>
    </div>
  )
}

function NoteBlock({
  id,
  title,
  visibility,
  hint,
  error,
  children,
}: {
  id: string
  title: string
  visibility: "private" | "shared"
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  const isShared = visibility === "shared"
  return (
    <div
      className={cn(
        "space-y-2 rounded-xl border p-4",
        isShared
          ? "border-secondary/35 border-l-4 border-l-secondary bg-secondary-soft/35"
          : "border-line bg-surface-low/40",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold tracking-[0.04em] text-foreground uppercase">
          {title}
        </label>
        {isShared ? (
          <Chip className="bg-secondary-soft text-secondary-ink">Sinh viên xem được</Chip>
        ) : (
          <Chip className="ring-1 ring-line">Chỉ chuyên viên</Chip>
        )}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-sos-ink">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={cn("text-xs", isShared ? "font-medium text-secondary-ink" : "text-muted-foreground")}>
            {hint}
          </p>
        )
      )}
    </div>
  )
}
