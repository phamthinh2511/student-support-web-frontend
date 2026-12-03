"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Info } from "lucide-react"
import { useState } from "react"
import { REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import { COUNSELOR_SOS_QUEUE_QUERY_KEY, counselorSosApi, counselorSosDetailQueryKey, USE_BACKEND } from "@/lib/api/counselor-sos"
import { mockCounselorApi, type AlertContext, type SendAlertRequest } from "@/mocks"
import { useTicketQueueStore } from "@/stores"
import type { ApiError, ContactView, ID, RequestListItem } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const num = (v: string | null) => (v && Number(v) > 0 ? Number(v) : null)

export function NewAlertView() {
  const ready = useCounselorReady()
  const search = useSearchParams()
  const studentId = num(search.get("student"))
  const requestId = num(search.get("request"))
  const profileId = num(search.get("profile"))
  const ctx = useQuery({
    enabled: ready && studentId !== null,
    queryKey: ["alert-context", studentId, requestId],
    queryFn: () => (USE_BACKEND ? counselorSosApi.getAlertContext(studentId!, requestId) : mockCounselorApi.getAlertContext(studentId!, requestId)),
  })

  return (
    <>
      <PageHeader title="Khởi tạo cảnh báo khẩn" />
      {studentId === null ? (
        <Notice tone="info">
          Mở màn này từ một hồ sơ hoặc sự kiện cụ thể.{" "}
          <Link href="/profiles" className="font-semibold underline">
            Về Hồ sơ được giao
          </Link>
        </Notice>
      ) : ctx.isError ? (
        <Notice tone="error">{(ctx.error as unknown as ApiError).message}</Notice>
      ) : !ctx.data ? (
        <SkeletonRows rows={3} className="h-40 rounded-xl" />
      ) : (
        <AlertForm ctx={ctx.data} profileId={profileId ?? ctx.data.profile?.profileId ?? null} />
      )}
    </>
  )
}

function contactNote(c: ContactView) {
  if (!c.isVerified) return "Chưa xác minh — không thể chọn"
  if (!c.alertPermission) return "Sinh viên đã thu hồi quyền nhận cảnh báo — không thể chọn"
  return "Đã xác minh · quyền SOS còn hiệu lực"
}

function AlertForm({ ctx, profileId }: { ctx: AlertContext; profileId: ID | null }) {
  const router = useRouter()
  const qc = useQueryClient()
  const { student, request } = ctx
  const primary = student.contacts.find((c) => c.priority === 1 && c.isEligibleRecipient)

  const [reason, setReason] = useState("")
  const [contactIds, setContactIds] = useState<ID[]>(primary ? [primary.contactId] : [])
  const [includeSchool, setIncludeSchool] = useState(!student.contacts.some((c) => c.isEligibleRecipient))
  const [alternateReason, setAlternateReason] = useState("")
  const [assessed, setAssessed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})

  const needsAlternate = includeSchool || (primary !== undefined && !contactIds.includes(primary.contactId))

  const send = useMutation<RequestListItem | { requestId: ID }, ApiError, SendAlertRequest>({
    mutationFn: (payload) => (USE_BACKEND ? counselorSosApi.sendAlert(payload) : mockCounselorApi.sendAlert(payload)),
    onSuccess: (item) => {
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

  const err = (k: string) => clientErrors[k] ?? send.error?.fieldErrors?.[k]?.[0]

  function validate() {
    const next: Record<string, string> = {}
    if (!reason.trim()) next.reason = "Ghi lý do cần phối hợp khẩn lúc này."
    if (!contactIds.length && !includeSchool) next.recipients = "Chọn ít nhất một người nhận."
    if (needsAlternate && !alternateReason.trim()) next.alternateReason = "Ghi lý do không chọn người liên hệ chính."
    if (!assessed) next.assessed = "Xác nhận đã đánh giá người nhận trước khi gửi."
    setClientErrors(next)
    const first = ["reason", "recipients", "alternateReason", "assessed"].find((k) => next[k])
    if (first) document.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus()
    return !first
  }

  const recipientNames = [
    ...student.contacts.filter((c) => contactIds.includes(c.contactId)).map((c) => `${c.fullName} (${c.relationship})`),
    ...(includeSchool ? ["Đầu mối khẩn cấp của trường"] : []),
  ]

  return (
    <div className="grid max-w-6xl grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <Card className="space-y-6 lg:col-span-7">
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-muted-foreground">
          <span>
            Sinh viên: <b className="text-foreground" translate="no">{student.fullName}</b> · {student.studentCode}
          </span>
          <span>
            Nguồn: <b className="text-foreground">{request ? `${REQUEST_SOURCE_LABEL[request.source]} · ${request.requestCode}` : "Chuyên viên khởi tạo"}</b>
          </span>
        </p>

        <Field id="alert-reason" label="Lý do khởi tạo" error={err("reason")}>
          <textarea
            {...describedBy("alert-reason", err("reason"))}
            data-field="reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Vì sao cần phối hợp khẩn lúc này…"
            className={cn(controlClass, "h-auto min-h-24 py-2.5")}
          />
        </Field>

        <fieldset className="space-y-3.5" aria-describedby={err("recipients") ? "recipients-error" : undefined}>
          <legend className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">Người nhận</legend>
          {student.contacts.map((c, i) => (
            <label key={c.contactId} className={cn("flex items-start gap-2.5 text-[13px]", c.isEligibleRecipient ? "cursor-pointer" : "cursor-not-allowed opacity-60")}>
              <input
                type="checkbox"
                data-field={i === 0 ? "recipients" : undefined}
                disabled={!c.isEligibleRecipient}
                checked={contactIds.includes(c.contactId)}
                onChange={(e) => setContactIds((ids) => (e.target.checked ? [...ids, c.contactId] : ids.filter((x) => x !== c.contactId)))}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="block font-semibold" translate="no">
                  {c.fullName} · {c.relationship} — {c.priority === 1 ? "Liên hệ chính" : "Dự phòng"}
                </span>
                <span className="block text-xs text-muted-foreground">{contactNote(c)}</span>
              </span>
            </label>
          ))}
          {student.contacts.length === 0 && <p className="text-[13px] text-muted-foreground">Sinh viên chưa đăng ký người liên hệ khẩn cấp.</p>}
          <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
            <input
              type="checkbox"
              data-field={student.contacts.length === 0 ? "recipients" : undefined}
              checked={includeSchool}
              onChange={(e) => setIncludeSchool(e.target.checked)}
              className="mt-0.5 size-4 accent-primary"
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
            label="Lý do chọn người nhận thay thế"
            error={err("alternateReason")}
            hint="Bắt buộc khi không gửi cho người liên hệ chính hoặc có gửi đầu mối trường."
          >
            <textarea
              {...describedBy("alert-alt", err("alternateReason"), "x")}
              data-field="alternateReason"
              value={alternateReason}
              onChange={(e) => setAlternateReason(e.target.value)}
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
              onChange={(e) => setAssessed(e.target.checked)}
              aria-invalid={err("assessed") ? true : undefined}
              className="mt-0.5 size-4 accent-primary"
            />
            Tôi đã đánh giá người nhận có khả năng hỗ trợ an toàn
          </label>
          {err("assessed") && <p className="mt-1 text-xs font-medium text-sos-ink">{err("assessed")}</p>}
        </div>

        <fieldset>
          <legend className="mb-2 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">Căn cứ chia sẻ</legend>
          <div className="flex flex-wrap gap-2">
            <span aria-current="true" className="inline-flex min-h-9 items-center rounded-md border-[1.5px] border-primary px-3.5 text-[13px] font-medium text-primary">
              Chấp thuận của sinh viên
            </span>
            <span aria-disabled="true" className="inline-flex min-h-9 items-center rounded-md border border-line px-3.5 text-[13px] text-muted-foreground">
              Chia sẻ ngoại lệ
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Chia sẻ ngoại lệ (không có chấp thuận) chỉ quản trị viên phê duyệt và thực hiện.</p>
        </fieldset>

        {send.error && !send.error.fieldErrors && <Notice tone="error">{send.error.message}</Notice>}

        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonClass.danger} onClick={() => validate() && setConfirming(true)}>
            Gửi cảnh báo
          </button>
          <button type="button" className={buttonClass.quiet} onClick={() => router.back()}>
            Hủy
          </button>
        </div>
      </Card>

      <Card title="Nội dung người nhận thấy" className="space-y-4 lg:col-span-5">
        <div className="space-y-1 rounded-xl border border-line bg-surface-low p-4 text-[13px]">
          <p className="text-xs text-muted-foreground">Thông báo đẩy (FCM)</p>
          <p className="font-semibold">Yêu cầu liên hệ khẩn</p>
          <p className="text-muted-foreground">
            Mã sự kiện <span translate="no">{request?.requestCode ?? "[cấp khi gửi]"}</span>. Mở ứng dụng để xem và phản hồi.
          </p>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-secondary-soft/60 p-3 text-xs text-secondary-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          Không gửi điểm khảo sát, nội dung tham vấn hay mô tả tình huống.
        </p>
      </Card>

      <ConfirmDialog
        open={confirming}
        title="Gửi cảnh báo khẩn?"
        description={
          <>
            Gửi thông báo đẩy tới: <b className="text-foreground">{recipientNames.join(", ")}</b>. Thao tác được ghi nhật ký và không thu hồi được.
          </>
        }
        confirmLabel="Gửi ngay"
        tone="danger"
        pending={send.isPending}
        onConfirm={() =>
          send.mutate({ studentId: student.studentId, profileId, requestId: request?.requestId ?? null, reason, contactIds, includeSchool, alternateReason })
        }
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
