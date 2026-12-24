"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Info, Phone, ShieldCheck } from "lucide-react"
import { useEffect, useState } from "react"
import { REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import { COUNSELOR_SOS_QUEUE_QUERY_KEY, counselorSosApi, counselorSosDetailQueryKey, USE_BACKEND } from "@/lib/api/counselor-sos"
import { mockCounselorApi, type AlertContext, type SendAlertRequest } from "@/mocks"
import { useAuthStore, useTicketQueueStore } from "@/stores"
import type { ApiError, ContactView, ID, RequestListItem } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const num = (v: string | null) => (v && Number(v) > 0 ? Number(v) : null)
const ALERT_FIELDS = ["reason", "recipients", "alternateReason", "assessed"] as const

export function NewAlertView() {
  const ready = useCounselorReady()
  const router = useRouter()
  const search = useSearchParams()
  const studentId = num(search.get("student"))
  const requestId = num(search.get("request"))
  const profileId = num(search.get("profile"))
  const [dirty, setDirty] = useState(false)
  const [leaveHref, setLeaveHref] = useState<string | null>(null)

  const ctx = useQuery({
    enabled: ready && studentId !== null,
    queryKey: ["alert-context", studentId, requestId],
    queryFn: () => (USE_BACKEND ? counselorSosApi.getAlertContext(studentId!, requestId) : mockCounselorApi.getAlertContext(studentId!, requestId)),
  })

  const effectiveProfileId = profileId ?? ctx.data?.profile?.profileId ?? null
  const backHref = ctx.data?.request
    ? `/tickets?id=${ctx.data.request.requestId}`
    : effectiveProfileId
      ? `/profiles?id=${effectiveProfileId}`
      : "/profiles"
  const backLabel = ctx.data?.request ? "Sự kiện SOS" : "Hồ sơ được giao"

  function requestLeave(href: string) {
    if (dirty) setLeaveHref(href)
    else router.push(href)
  }

  return (
    <>
      <Link
        href={backHref}
        onClick={(e) => {
          if (dirty) {
            e.preventDefault()
            setLeaveHref(backHref)
          }
        }}
        className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {backLabel}
      </Link>
      <PageHeader title="Khởi tạo cảnh báo khẩn" />
      {studentId === null ? (
        <Notice tone="info">
          Mở màn này từ một hồ sơ hoặc sự kiện cụ thể.{" "}
          <Link href="/profiles" className="font-semibold underline">
            Về Hồ sơ được giao
          </Link>
        </Notice>
      ) : ctx.isError ? (
        <div className="space-y-3">
          <Notice tone="error">{(ctx.error as unknown as ApiError)?.message ?? "Không tải được thông tin ngữ cảnh cảnh báo."}</Notice>
          <button type="button" onClick={() => void ctx.refetch()} className={buttonClass.quiet}>
            Thử lại
          </button>
        </div>
      ) : !ctx.data ? (
        <SkeletonRows rows={3} className="h-40 rounded-xl" />
      ) : (
        <AlertForm
          ctx={ctx.data}
          profileId={effectiveProfileId}
          backHref={backHref}
          onDirtyChange={setDirty}
          onRequestLeave={requestLeave}
        />
      )}

      <ConfirmDialog
        open={leaveHref !== null}
        tone="softDanger"
        title="Rời khỏi biểu mẫu cảnh báo?"
        description="Nội dung lý do bạn đã nhập chưa được gửi và sẽ bị xóa khi rời trang."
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

function contactNote(c: ContactView) {
  if (!c.isVerified) return "Chưa xác minh — không thể chọn"
  if (!c.alertPermission) return "Sinh viên đã thu hồi quyền nhận cảnh báo — không thể chọn"
  return "Đã xác minh · quyền SOS còn hiệu lực"
}

function AlertForm({
  ctx,
  profileId,
  backHref,
  onDirtyChange,
  onRequestLeave,
}: {
  ctx: AlertContext
  profileId: ID | null
  backHref: string
  onDirtyChange: (dirty: boolean) => void
  onRequestLeave: (href: string) => void
}) {
  const router = useRouter()
  const qc = useQueryClient()
  const { student, request } = ctx
  const primary = student.contacts.find((c) => c.priority === 1 && c.isEligibleRecipient)
  const firstEligibleContactId = student.contacts.find((c) => c.isEligibleRecipient)?.contactId ?? null

  const [reason, setReason] = useState("")
  const [contactIds, setContactIds] = useState<ID[]>(primary ? [primary.contactId] : [])
  const [includeSchool, setIncludeSchool] = useState(!student.contacts.some((c) => c.isEligibleRecipient))
  const [alternateReason, setAlternateReason] = useState("")
  const [assessed, setAssessed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})

  const needsAlternate = includeSchool || (primary !== undefined && !contactIds.includes(primary.contactId))
  const isDirty = Boolean(reason.trim() || alternateReason.trim())

  useEffect(() => {
    onDirtyChange(isDirty)
    return () => onDirtyChange(false)
  }, [isDirty, onDirtyChange])

  const send = useMutation<RequestListItem | { requestId: ID }, ApiError, SendAlertRequest>({
    mutationFn: (payload) => (USE_BACKEND ? counselorSosApi.sendAlert(payload) : mockCounselorApi.sendAlert(payload)),
    onSuccess: (item) => {
      onDirtyChange(false)
      if ("requestCode" in item) {
        useTicketQueueStore.getState().upsert(item)
        void qc.invalidateQueries({ queryKey: ["request", item.requestId] })
      } else {
        void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
        void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(item.requestId) })
      }
      void qc.invalidateQueries({ queryKey: ["profile"] })
      router.push(`/tickets?id=${item.requestId}`)
    },
    onError: () => setConfirming(false),
  })

  useEffect(() => {
    if (!isDirty || send.isPending) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [isDirty, send.isPending])

  const err = (k: string) => clientErrors[k] ?? send.error?.fieldErrors?.[k]?.[0]

  function clearError(k: string) {
    setClientErrors((prev) => {
      if (!prev[k]) return prev
      const next = { ...prev }
      delete next[k]
      return next
    })
  }

  function validate() {
    const next: Record<string, string> = {}
    if (!reason.trim()) next.reason = "Ghi lý do cần phối hợp khẩn lúc này."
    if (!contactIds.length && !includeSchool) next.recipients = "Chọn ít nhất một người nhận."
    if (needsAlternate && !alternateReason.trim()) next.alternateReason = "Ghi lý do không chọn người liên hệ chính."
    if (!assessed) next.assessed = "Xác nhận đã đánh giá người nhận trước khi gửi."
    setClientErrors(next)
    const first = ALERT_FIELDS.find((k) => next[k])
    if (first) {
      const target = document.querySelector<HTMLElement>(`[data-field="${first}"]`)
      target?.scrollIntoView({ behavior: "smooth", block: "center" })
      target?.focus()
    }
    return !first
  }

  const recipientNames = [
    ...student.contacts.filter((c) => contactIds.includes(c.contactId)).map((c) => `${c.fullName} (${c.relationship})`),
    ...(includeSchool ? ["Đầu mối khẩn cấp của trường"] : []),
  ]

  const hasUnmappedSendError = Boolean(
    send.error &&
      (!send.error.fieldErrors ||
        Object.keys(send.error.fieldErrors).some((k) => !(ALERT_FIELDS as readonly string[]).includes(k))),
  )
  const reasonPreview = reason.trim().slice(0, 140)
  const senderName = useAuthStore((s) => s.user?.displayName ?? "")
  const onlySchoolSelected = contactIds.length === 0 && includeSchool

  return (
    <div className="grid max-w-6xl grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (validate()) setConfirming(true)
          }}
          className="space-y-6"
        >
          <div className="space-y-1.5 rounded-xl border border-line bg-surface-low/60 p-3.5 text-[13px] text-muted-foreground">
            <p className="flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Sinh viên:{" "}
                <b className="text-foreground" translate="no">
                  {student.fullName}
                </b>{" "}
                · <span className="tabular-nums" translate="no">{student.studentCode}</span>
              </span>
              {student.faculty && <span>Khoa: {student.faculty}</span>}
              <span>
                Nguồn:{" "}
                <b className="text-foreground">
                  {request ? `${REQUEST_SOURCE_LABEL[request.source]} · ${request.requestCode}` : "Chuyên viên khởi tạo"}
                </b>
              </span>
            </p>
            {student.phoneNumber && (
              <p className="pt-0.5 text-xs">
                SĐT sinh viên:{" "}
                <a
                  href={`tel:${student.phoneNumber}`}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline tabular-nums"
                  translate="no"
                >
                  <Phone aria-hidden className="size-3.5" />
                  {student.phoneNumber}
                </a>
              </p>
            )}
          </div>

          <Field id="alert-reason" label="Lý do khởi tạo *" error={err("reason")}>
            <textarea
              {...describedBy("alert-reason", err("reason"))}
              data-field="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value)
                clearError("reason")
              }}
              placeholder="Vì sao cần phối hợp khẩn lúc này…"
              className={cn(controlClass, "h-auto min-h-24 py-2.5")}
            />
          </Field>

          <fieldset className="space-y-3.5" aria-describedby={err("recipients") ? "recipients-error" : undefined}>
            <legend className="mb-3 text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase">Người nhận *</legend>
            {student.contacts.map((c) => {
              const isFocusTarget = firstEligibleContactId === c.contactId
              return (
                <div key={c.contactId} className="flex flex-wrap items-start justify-between gap-2">
                  <label className={cn("flex min-w-0 flex-1 items-start gap-2.5 text-[13px]", c.isEligibleRecipient ? "cursor-pointer" : "cursor-not-allowed")}>
                    <input
                      type="checkbox"
                      data-field={isFocusTarget ? "recipients" : undefined}
                      disabled={!c.isEligibleRecipient}
                      checked={contactIds.includes(c.contactId)}
                      onChange={(e) => {
                        setContactIds((ids) => (e.target.checked ? [...ids, c.contactId] : ids.filter((x) => x !== c.contactId)))
                        clearError("recipients")
                      }}
                      className="mt-0.5 size-4 shrink-0 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className={cn("block font-semibold", !c.isEligibleRecipient && "opacity-60")} translate="no">
                        {c.fullName} · {c.relationship} — {c.priority === 1 ? "Liên hệ chính" : "Dự phòng"}
                      </span>
                      <span className="block text-xs text-muted-foreground">{contactNote(c)}</span>
                    </span>
                  </label>
                  {c.phoneNumber && (
                    <a
                      href={`tel:${c.phoneNumber}`}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-surface-low hover:underline tabular-nums"
                      translate="no"
                    >
                      <Phone aria-hidden className="size-3.5" />
                      {c.phoneNumber}
                    </a>
                  )}
                </div>
              )
            })}
            {student.contacts.length === 0 && (
              <p className="text-[13px] text-muted-foreground">Sinh viên chưa đăng ký người liên hệ khẩn cấp.</p>
            )}
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input
                type="checkbox"
                data-field={firstEligibleContactId === null ? "recipients" : undefined}
                checked={includeSchool}
                onChange={(e) => {
                  setIncludeSchool(e.target.checked)
                  clearError("recipients")
                }}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>
                <span className="block font-semibold">Đầu mối khẩn cấp của trường</span>
                <span className="block text-xs text-muted-foreground">Dùng khi liên hệ gia đình có thể làm tăng nguy hiểm</span>
              </span>
            </label>
            {err("recipients") && (
              <p id="recipients-error" className="text-xs font-medium text-sos-ink">
                {err("recipients")}
              </p>
            )}
          </fieldset>

          {needsAlternate && (
            <Field
              id="alert-alt"
              label="Lý do chọn người nhận thay thế *"
              error={err("alternateReason")}
              hint="Bắt buộc khi không gửi cho người liên hệ chính hoặc có gửi đầu mối trường."
            >
              <textarea
                {...describedBy("alert-alt", err("alternateReason"), "Bắt buộc khi không gửi cho người liên hệ chính hoặc có gửi đầu mối trường.")}
                data-field="alternateReason"
                value={alternateReason}
                onChange={(e) => {
                  setAlternateReason(e.target.value)
                  clearError("alternateReason")
                }}
                className={cn(controlClass, "h-auto min-h-20 py-2.5")}
              />
            </Field>
          )}

          <div>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] font-semibold">
              <input
                type="checkbox"
                data-field="assessed"
                checked={assessed}
                onChange={(e) => {
                  setAssessed(e.target.checked)
                  clearError("assessed")
                }}
                aria-invalid={err("assessed") ? true : undefined}
                aria-describedby={err("assessed") ? "assessed-error" : undefined}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              Tôi đã đánh giá người nhận có khả năng hỗ trợ an toàn
            </label>
            {err("assessed") && (
              <p id="assessed-error" className="mt-1 text-xs font-medium text-sos-ink">
                {err("assessed")}
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-surface-low/60 p-3.5 text-xs">
            <p className="font-semibold tracking-[0.06em] text-muted-foreground uppercase">Căn cứ chia sẻ</p>
            <ul className="space-y-1.5 text-foreground">
              {contactIds.length > 0 && (
                <li className="flex items-start gap-2">
                  <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>Chấp thuận của sinh viên (áp dụng cho người liên hệ đã chọn).</span>
                </li>
              )}
              {includeSchool && (
                <li className="flex items-start gap-2">
                  <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-secondary" />
                  <span>Quy trình an toàn nhà trường (gửi đầu mối khẩn cấp của trường).</span>
                </li>
              )}
              {contactIds.length === 0 && !includeSchool && (
                <li className="text-muted-foreground">Chọn người nhận ở trên để xác định căn cứ chia sẻ tương ứng.</li>
              )}
            </ul>
            <p className="text-muted-foreground">Chia sẻ ngoại lệ (không có chấp thuận) chỉ quản trị viên phê duyệt và thực hiện.</p>
          </div>

          <div aria-live="polite" className="empty:hidden">
            {hasUnmappedSendError && <Notice tone="error">{send.error?.message}</Notice>}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={send.isPending}
              aria-busy={send.isPending || undefined}
              className={buttonClass.danger}
            >
              Gửi cảnh báo
            </button>
            <button type="button" className={buttonClass.quiet} onClick={() => onRequestLeave(backHref)}>
              Hủy
            </button>
          </div>
        </form>
      </Card>

      <Card title="Nội dung người nhận thấy" className="space-y-4 lg:sticky lg:top-20 lg:col-span-5">
        <div className="space-y-1.5 rounded-xl border border-line bg-surface-low p-4 text-[13px]">
          <p className="text-xs text-muted-foreground">
            {onlySchoolSelected ? "Thông báo nội bộ đầu mối khẩn cấp trường" : "Thông báo đẩy trên ứng dụng"}
          </p>
          <p className="font-semibold">Yêu cầu liên hệ khẩn</p>
          <p className="text-muted-foreground">
            Mã sự kiện <span translate="no">{request?.requestCode ?? "[cấp khi gửi]"}</span>.{" "}
            {onlySchoolSelected
              ? `Đầu mối trường liên hệ chuyên viên ${senderName} để phối hợp xử lý theo quy trình.`
              : "Mở ứng dụng để xem và phản hồi."}
          </p>
        </div>

        <div className="space-y-1.5 text-xs">
          <p className="font-semibold text-foreground">Người nhận đang chọn ({recipientNames.length})</p>
          {recipientNames.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
              {recipientNames.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Chưa chọn người nhận.</p>
          )}
        </div>

        <p className="flex items-start gap-2 rounded-xl bg-secondary-soft/60 p-3 text-xs text-secondary-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Không gửi điểm khảo sát, nội dung tham vấn hay mô tả tình huống.
        </p>
      </Card>

      <ConfirmDialog
        open={confirming}
        title="Gửi cảnh báo khẩn?"
        description={
          <div className="space-y-2">
            <p>
              Sinh viên:{" "}
              <b className="text-foreground" translate="no">
                {student.fullName}
              </b>{" "}
              (<span className="tabular-nums" translate="no">{student.studentCode}</span>)
            </p>
            <p>
              Gửi tới: <b className="text-foreground">{recipientNames.join(", ")}</b>.
            </p>
            {reasonPreview && (
              <p className="rounded-lg bg-surface-low px-3 py-2 text-xs text-foreground">
                Lý do: “{reasonPreview}
                {reason.trim().length > 140 ? "…" : ""}”
              </p>
            )}
            <p className="text-xs text-muted-foreground">Thao tác được ghi nhật ký và không thể thu hồi.</p>
          </div>
        }
        confirmLabel="Gửi ngay"
        tone="danger"
        pending={send.isPending}
        onConfirm={() =>
          send.mutate({
            studentId: student.studentId,
            profileId,
            requestId: request?.requestId ?? null,
            reason,
            contactIds,
            includeSchool,
            alternateReason,
          })
        }
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
