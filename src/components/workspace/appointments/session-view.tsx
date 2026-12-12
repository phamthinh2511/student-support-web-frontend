"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { dateTimeFmt, hhmm, slotLabel, toISODate, toLocalDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  COUNSELOR_APPOINTMENTS_QUERY_KEY,
  COUNSELOR_SCHEDULE_QUERY_KEY,
  COUNSELOR_SESSION_QUERY_KEY,
  counselorAppointmentsApi,
  type SaveSessionPayload,
  type SessionWorkspace,
} from "@/lib/api/appointments"
import { COUNSELOR_PROFILE_DETAIL_KEY, COUNSELOR_PROFILES_QUERY_KEY } from "@/lib/api/support-profiles"
import type { ApiError, ID } from "@/types"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { Chip, SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

type FieldKey = "content" | "sessionEnd"

const textareaClass = cn(controlClass, "h-auto min-h-24 py-2.5")

export function SessionView() {
  const ready = useCounselorReady()
  const appointmentId: ID = Number(useParams<{ id: string }>().id)
  const query = useQuery({
    enabled: ready && Number.isFinite(appointmentId) && appointmentId > 0,
    queryKey: COUNSELOR_SESSION_QUERY_KEY(appointmentId),
    queryFn: () => counselorAppointmentsApi.getSessionWorkspace(appointmentId),
  })

  return (
    <>
      <Link href="/appointments" className="mb-2 inline-flex min-h-9 items-center gap-1 rounded-md text-[13px] font-medium text-primary hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Lịch hẹn
      </Link>
      <PageHeader title="Ghi phiên tham vấn" />
      {query.isError ? (
        <Notice tone="error">{(query.error as unknown as ApiError).message}</Notice>
      ) : !query.data ? (
        <SkeletonRows rows={3} className="h-40 rounded-xl" />
      ) : (
        <SessionForm ws={query.data} />
      )}
    </>
  )
}

function SessionForm({ ws }: { ws: SessionWorkspace }) {
  const router = useRouter()
  const qc = useQueryClient()
  const formRef = useRef<HTMLFormElement>(null)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [followUpPlan, setFollowUpPlan] = useState("")
  const [dirty, setDirty] = useState(false)
  const { appointment: a, session, canEdit } = ws
  const latest = session?.latest
  const date = toISODate(new Date(a.startTime))

  const save = useMutation<SessionWorkspace, ApiError, SaveSessionPayload>({
    mutationFn: (req) => counselorAppointmentsApi.saveSession(a.appointmentId, req),
    onSuccess: (next) => {
      setDirty(false)
      setErrors({})
      setFollowUpPlan("")
      qc.setQueryData(COUNSELOR_SESSION_QUERY_KEY(a.appointmentId), next)
      void qc.invalidateQueries({ queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SCHEDULE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILES_QUERY_KEY })
      if (next.appointment.profileId) {
        void qc.invalidateQueries({ queryKey: COUNSELOR_PROFILE_DETAIL_KEY(next.appointment.profileId) })
      }
      void qc.invalidateQueries({ queryKey: ["profile"] })
    },
    onError: (err) => {
      const next: Partial<Record<FieldKey, string>> = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k as FieldKey] = v[0]
      setErrors(next)
      const first = (["content", "sessionEnd"] as const).find((k) => next[k])
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
    },
  })

  // Cảnh báo khi rời trang mà chưa lưu ghi chú phiên tham vấn.
  useEffect(() => {
    if (!canEdit || !dirty || save.isPending) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [canEdit, dirty, save.isPending])

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const get = (k: string) => String(f.get(k) ?? "")
    const startVal = get("sessionStart")
    const endVal = get("sessionEnd")
    save.mutate({
      sessionStart: startVal ? toLocalDateTime(date, startVal) : null,
      sessionEnd: endVal ? toLocalDateTime(date, endVal) : null,
      content: get("content"),
      assessment: get("assessment"),
      sharedInstructions: get("sharedInstructions"),
      followUpPlan,
      nextAppointmentDate: get("nextAppointmentDate") || null,
    })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-8">
        <p className="mb-5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
          <span>
            Sinh viên: <b className="text-foreground" translate="no">{a.student.fullName}</b>
          </span>
          <span>
            Lịch hẹn: <b className="text-foreground tabular-nums">{slotLabel(a.startTime)}</b>
          </span>
          <span>
            Người thực hiện: <b className="text-foreground">Bạn</b>
            {a.isSubstituteForMe && ` (dạy thay ${a.counselor.fullName})`}
          </span>
        </p>

        {!canEdit && (
          <div className="mb-5">
            <Notice tone="info">Chỉ người thực hiện buổi được sửa ghi chú của buổi đó. Bạn đang xem bản hiện hành.</Notice>
          </div>
        )}

        <form ref={formRef} noValidate onSubmit={onSubmit} onChange={() => { if (canEdit) setDirty(true) }} className="space-y-5">
          <fieldset disabled={!canEdit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="s-start" label="Bắt đầu">
                <input id="s-start" name="sessionStart" type="time" defaultValue={hhmm(session?.sessionTime ?? a.startTime)} className={controlClass} />
              </Field>
              <Field id="s-end" label="Kết thúc" error={errors.sessionEnd}>
                <input {...describedBy("s-end", errors.sessionEnd)} name="sessionEnd" type="time" defaultValue={hhmm(a.endTime)} className={controlClass} />
              </Field>
            </div>

            <NoteBlock title="Nội dung cần thiết" visibility="private">
              <Field id="s-content" label="Các vấn đề chính đã trao đổi" error={errors.content}>
                <textarea
                  {...describedBy("s-content", errors.content)}
                  name="content"
                  defaultValue={latest?.content ?? ""}
                  placeholder="Các vấn đề chính đã trao đổi…"
                  className={textareaClass}
                />
              </Field>
            </NoteBlock>

            <NoteBlock title="Nhận định chuyên môn" visibility="private">
              <Field id="s-assessment" label="Nhận định chuyên môn">
                <textarea
                  id="s-assessment"
                  name="assessment"
                  defaultValue={latest?.assessment ?? ""}
                  placeholder="Ghi chú chuyên môn – sinh viên và người liên hệ không xem được…"
                  className={textareaClass}
                />
              </Field>
            </NoteBlock>

            <NoteBlock title="Hướng dẫn chia sẻ" visibility="shared">
              <Field id="s-shared" label="Hướng dẫn được chia sẻ">
                <textarea
                  id="s-shared"
                  name="sharedInstructions"
                  defaultValue={latest?.sharedInstructions ?? ""}
                  placeholder="Lời khuyên, bài tập cho sinh viên…"
                  className={textareaClass}
                />
              </Field>
            </NoteBlock>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="s-plan" label="Kế hoạch theo dõi" hint={ws.latestPlan ? `Hiện tại: ${ws.latestPlan}` : undefined}>
                <input
                  {...describedBy("s-plan", undefined, ws.latestPlan ?? undefined)}
                  name="followUpPlan"
                  value={followUpPlan}
                  onChange={(e) => setFollowUpPlan(e.target.value)}
                  autoComplete="off"
                  placeholder="Hẹn lại / liên hệ lại / chuyển chuyên môn…"
                  className={controlClass}
                />
              </Field>
              <Field id="s-next" label="Ngày hẹn tiếp theo">
                <input
                  id="s-next"
                  name="nextAppointmentDate"
                  type="date"
                  min={date}
                  defaultValue={latest?.nextAppointmentDate ? toISODate(new Date(latest.nextAppointmentDate)) : ""}
                  className={controlClass}
                />
              </Field>
            </div>
          </fieldset>

          <div aria-live="polite" className="empty:hidden">
            {save.error && !save.error.fieldErrors ? (
              <Notice tone="error">{save.error.message}</Notice>
            ) : (
              save.data?.session?.latest && (
                <Notice tone="success">Đã lưu phiên bản {save.data.session.latest.version}. Bản cũ vẫn được giữ trong lịch sử.</Notice>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            {canEdit && (
              <button type="submit" disabled={save.isPending} className={buttonClass.primary}>
                {save.isPending ? "Đang lưu…" : session ? "Lưu phiên bản mới" : "Lưu phiên"}
              </button>
            )}
            <button type="button" onClick={() => router.push("/appointments")} className={buttonClass.quiet}>
              {canEdit ? "Hủy" : "Quay lại"}
            </button>
          </div>
        </form>
      </Card>

      <Card title="Lịch sử chỉnh sửa" className="lg:col-span-4">
        <p className="mb-4 text-xs text-muted-foreground">
          Mỗi lần sửa tạo phiên bản mới, không ghi đè bản cũ. Chỉ người thực hiện buổi được sửa ghi chú của buổi đó.
        </p>
        {session ? (
          <ol className="divide-y divide-line border-t border-line">
            {[...session.versions].reverse().map((v) => (
              <li key={v.versionId} className="py-3">
                <p className="text-[13px] font-semibold">
                  Phiên bản {v.version}
                  {v.versionId === session.latest.versionId && <span className="font-normal text-muted-foreground"> (hiện hành)</span>}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {v.editor.fullName} · {dateTimeFmt.format(new Date(v.editedAt))}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="border-t border-line pt-3 text-[13px] text-muted-foreground">Chưa có phiên bản nào. Lưu lần đầu sẽ tạo phiên bản 1.</p>
        )}
      </Card>
    </div>
  )
}

function NoteBlock({ title, visibility, children }: { title: string; visibility: "private" | "shared"; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">{title}</span>
        {visibility === "private" ? (
          <Chip className="ring-1 ring-line">Chỉ chuyên viên</Chip>
        ) : (
          <Chip className="bg-secondary-soft text-secondary-ink">Sinh viên xem được</Chip>
        )}
      </div>
      {children}
    </div>
  )
}
