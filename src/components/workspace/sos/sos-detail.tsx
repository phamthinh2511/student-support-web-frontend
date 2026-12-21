"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Copy, ExternalLink, Hand, MapPin, Phone } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { CALL_RESULT_LABEL, REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { CLOSE_BLOCKER_LABEL, getAckSla, getCloseBlockers } from "@/lib/domain/sla"
import { clock, dateTimeFmt, parseApiDate, timeFmt } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import {
  COUNSELOR_SOS_HANDOVER_CANDIDATES_QUERY_KEY,
  COUNSELOR_SOS_QUEUE_QUERY_KEY,
  counselorSosApi,
  counselorSosDetailQueryKey,
  USE_BACKEND,
} from "@/lib/api/counselor-sos"
import { mockCounselorApi } from "@/mocks"
import { selectCounselorId, selectUser, useAuthStore, useSlaClockStore, useTicketQueueStore } from "@/stores"
import type { ApiError, CallResult, EmergencyAlertView, ID, RequestDetail, RequestListItem } from "@/types"
import { buttonClass, ConfirmDialog, controlClass, describedBy, Field, Notice, PendingLabel, selectClass } from "@/components/common/ui"
import { Chip, SkeletonRows } from "../panel"
import { DeliveryStatusText, RequestStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

const ACTION_LABEL: Record<string, string> = {
  ACKNOWLEDGED: "Đã tiếp nhận",
  SEVERITY_SET: "Đặt mức xử lý",
  INTERNAL_NOTE: "Ghi chú nội bộ",
  CALL_LOGGED: "Ghi kết quả gọi",
  ALERT_CREATED: "Gửi cảnh báo người liên hệ",
  PARALLEL_UNIT_CONTACTED: "Báo đơn vị phối hợp",
  TRANSFERRED: "Chuyển chuyên viên",
  HANDOVER: "Bàn giao ca",
  AUTO_RELEASED: "Tự động trả về hàng đợi",
  FALSE_SOS_MARKED: "Đánh dấu bấm nhầm",
  CORRECTION_SENT: "Gửi đính chính",
  CLOSED: "Kết thúc sự kiện",
}

type Dialog = "handover" | "false" | "close" | null

/** Giữ lại lịch sử (cuộc gọi, thao tác, cảnh báo) đang cache nếu response mutation trả về withHistory=false. */
function mergeMutationDetail(prev: RequestDetail | undefined, next: RequestDetail): RequestDetail {
  if (!prev) return next
  return {
    ...next,
    callLogs: next.callLogs.length > 0 ? next.callLogs : prev.callLogs,
    actions: next.actions.length > 0 ? next.actions : prev.actions,
    alerts: next.alerts.length > 0 ? next.alerts : prev.alerts,
    updates: next.updates.length > 0 ? next.updates : prev.updates,
  }
}

/** Đồng bộ kết quả thao tác về hàng đợi (sidebar, danh sách) và chi tiết. */
function useRequestMutation<T>(
  id: ID,
  fn: (input: T) => Promise<RequestListItem | { listItem: RequestListItem; detail: RequestDetail }>,
  onDone?: () => void,
) {
  const qc = useQueryClient()
  return useMutation<RequestListItem | { listItem: RequestListItem; detail: RequestDetail }, ApiError, T>({
    mutationFn: fn,
    onSuccess: (res) => {
      if ("listItem" in res) {
        useTicketQueueStore.getState().upsert(res.listItem)
        qc.setQueryData<RequestDetail>(counselorSosDetailQueryKey(id), (prev) => mergeMutationDetail(prev, res.detail))
        void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(id) })
        void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
      } else {
        useTicketQueueStore.getState().upsert(res)
        void qc.invalidateQueries({ queryKey: ["request", id] })
      }
      onDone?.()
    },
  })
}

export function SosDetail({ id }: { id: ID }) {
  const ready = useCounselorReady()
  const me = useAuthStore(selectCounselorId)
  const user = useAuthStore(selectUser)
  const qc = useQueryClient()
  const hasAuditedRef = useRef<ID | null>(null)
  const query = useQuery({
    enabled: ready,
    queryKey: USE_BACKEND ? counselorSosDetailQueryKey(id) : ["request", id],
    queryFn: async () => {
      if (!USE_BACKEND) return mockCounselorApi.getRequest(id)
      const audit = hasAuditedRef.current !== id
      const detail = await counselorSosApi.getDetail(id, audit)
      hasAuditedRef.current = id
      return detail
    },
    refetchInterval: USE_BACKEND ? 4000 : false,
    refetchIntervalInBackground: USE_BACKEND,
  })
  const [dialog, setDialog] = useState<Dialog>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const mockAck = useRequestMutation(id, () => mockCounselorApi.acknowledge(id), () => {
    toast.success("Đã tiếp nhận. Gọi sinh viên ngay và ghi lại kết quả.")
  })
  const liveAck = useMutation<{ listItem: RequestListItem; detail: RequestDetail }, ApiError, void, (() => void) | undefined>({
    mutationFn: () => counselorSosApi.acknowledge(id),
    onMutate: () => useTicketQueueStore.getState().beginAcknowledge(id, { counselorId: me ?? 0, fullName: user?.displayName ?? "" }),
    onSuccess: ({ listItem, detail }) => {
      qc.setQueryData<RequestDetail>(counselorSosDetailQueryKey(id), (prev) => mergeMutationDetail(prev, detail))
      useTicketQueueStore.getState().finishAcknowledge(id, listItem)
      void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(id) })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
      toast.success("Đã tiếp nhận. Gọi sinh viên ngay và ghi lại kết quả.")
    },
    onError: (err, _vars, rollback) => {
      rollback?.()
      if (err.code === "ALREADY_ACKNOWLEDGED") {
        void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
        void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(id) })
      }
    },
  })
  const ack = USE_BACKEND ? liveAck : mockAck

  if (query.isError) return <Notice tone="error">{(query.error as unknown as ApiError).message}</Notice>
  if (!query.data) return <SkeletonRows rows={4} className="h-28 rounded-xl" />

  const r = query.data
  const closed = r.status === "CLOSED"
  const isMine = r.assignedTo === me
  const error = ack.error

  return (
    <section aria-labelledby="sos-detail-title" className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="sos-detail-title" className="text-lg font-semibold tabular-nums" translate="no">
              {r.requestCode}
            </h2>
            <RequestStatusChip status={r.status} />
            {r.isFalseSOS && <Chip>Bấm nhầm</Chip>}
            {r.isOutOfHours && <Chip>Ngoài giờ</Chip>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Nguồn: <span className="text-foreground">{REQUEST_SOURCE_LABEL[r.source]}</span> · Tạo lúc{" "}
            <span className="font-medium text-foreground tabular-nums">{dateTimeFmt.format(parseApiDate(r.createdAt))}</span>
            {r.assignee && (
              <>
                {" "}
                · Phụ trách: <span className="font-medium text-foreground">{isMine ? "Bạn" : r.assignee.fullName}</span>
              </>
            )}
          </p>
        </div>
        {!r.acknowledgedAt && !closed && (
          <button type="button" className={buttonClass.primary} disabled={ack.isPending} onClick={() => ack.mutate(undefined)}>
            <Hand aria-hidden className="size-4" />
            <PendingLabel pending={ack.isPending} idle="Tiếp nhận SOS" busy="Đang tiếp nhận…" />
          </button>
        )}
      </header>

      <div aria-live="polite" className="empty:hidden">
        {error ? <Notice tone="error">{error.message}</Notice> : flash && <Notice tone="success">{flash}</Notice>}
      </div>

      <SlaStrip request={r} />

      {/* Thanh chỉ dẫn 3 bước xử lý khủng hoảng */}
      {!closed && (
        <ol aria-label="Quy trình xử lý SOS" className="grid grid-cols-3 gap-2 rounded-lg bg-surface-low p-2 text-xs">
          {[
            { label: "1. Tiếp nhận", done: Boolean(r.acknowledgedAt) },
            { label: "2. Gọi SV & ghi nhận", done: r.callLogs.some((c) => c.targetType === "STUDENT") },
            { label: "3. Xử lý & Kết thúc", done: false },
          ].map((step) => (
            <li
              key={step.label}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-center font-semibold",
                step.done ? "bg-primary-soft text-accent-foreground" : "bg-card text-muted-foreground",
              )}
            >
              {step.label}
            </li>
          ))}
        </ol>
      )}

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <StudentCard request={r} />
        <div className="rounded-xl border border-line p-4">
          <SectionLabel>Sinh viên bổ sung</SectionLabel>
          {r.description && <p className="text-[13px]">{r.description}</p>}
          {r.updates.filter((u) => u.author.role === "STUDENT").length > 0 ? (
            <ul className="mt-2 space-y-2">
              {r.updates
                .filter((u) => u.author.role === "STUDENT")
                .map((u) => (
                  <li key={u.updateId} className="text-[13px]">
                    <span className="mr-1.5 text-xs text-muted-foreground tabular-nums">{timeFmt.format(parseApiDate(u.createdAt))}</span>
                    {u.content}
                    {u.isUnread && <Chip className="ml-1.5 bg-secondary-soft text-secondary-ink">Mới</Chip>}
                  </li>
                ))}
            </ul>
          ) : (
            !r.description && <p className="text-[13px] text-muted-foreground">Sinh viên chưa bổ sung thông tin.</p>
          )}
        </div>
      </div>

      {!closed && !r.acknowledgedAt ? (
        <div className="rounded-xl border border-line bg-surface-low/60 p-4 text-[13px] text-muted-foreground">
          Bấm <b className="text-foreground">Tiếp nhận SOS</b> ở trên để mở nhật ký cuộc gọi và các thao tác bàn giao / đánh dấu bấm nhầm / kết thúc.
        </div>
      ) : !closed && !isMine && r.assignee ? (
        <Notice tone="info">
          Sự kiện này đang do <b>{r.assignee.fullName}</b> phụ trách. Chỉ người phụ trách mới ghi cuộc gọi và kết thúc sự kiện.
        </Notice>
      ) : (
        <>
          <CallLogForm request={r} canLog={isMine && !closed} />
          <AlertsTable request={r} canSend={isMine && !closed} />
        </>
      )}
      <ActionLog request={r} />

      {closed ? (
        <div className="rounded-xl bg-surface-low p-4 text-[13px]">
          <SectionLabel>Kết quả xử lý</SectionLabel>
          <p>{r.resolutionNote}</p>
          {r.closedAt && <p className="mt-1 text-xs text-muted-foreground">Kết thúc lúc {dateTimeFmt.format(parseApiDate(r.closedAt))}</p>}
        </div>
      ) : isMine ? (
        <footer className="flex flex-col gap-3 border-t border-line pt-4 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-muted-foreground italic">Chỉ kết thúc khi đã có kết quả xử lý và bản ghi gọi sinh viên.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass.quiet} onClick={() => setDialog("handover")}>
              Bàn giao ca
            </button>
            {r.source === "STUDENT_SOS" && !r.isFalseSOS && (
              <button type="button" className={buttonClass.quiet} onClick={() => setDialog("false")}>
                Đánh dấu bấm nhầm
              </button>
            )}
            <button type="button" className={buttonClass.primary} onClick={() => setDialog("close")}>
              Kết thúc sự kiện
            </button>
          </div>
        </footer>
      ) : null}

      {dialog === "handover" && <HandoverDialog request={r} onClose={() => setDialog(null)} onDone={setFlash} />}
      {dialog === "false" && <FalseSosDialog request={r} onClose={() => setDialog(null)} onDone={setFlash} />}
      {dialog === "close" && <CloseDialog request={r} me={me} onClose={() => setDialog(null)} onDone={setFlash} />}
    </section>
  )
}

// ----------------------------- Mốc SLA -------------------------------

function SlaStrip({ request }: { request: RequestDetail }) {
  const now = useSlaClockStore((s) => s.now)
  const config = useSlaClockStore((s) => s.config)
  const sla = getAckSla(request, now, config)

  if (sla.phase === "ON_TIME") {
    return (
      <p className="flex flex-wrap justify-between gap-2 rounded-md bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
        <span>Chưa có người tiếp nhận</span>
        <span>
          Chuyển chuyên viên dự phòng sau <b className="tabular-nums">{clock(sla.msToBackup ?? 0)}</b>
        </span>
        <span>
          Đánh dấu quá hạn sau <b className="tabular-nums">{clock(sla.msToOverdue ?? 0)}</b>
        </span>
      </p>
    )
  }
  if (sla.phase === "BACKUP_ESCALATED") {
    return (
      <p className="flex flex-wrap justify-between gap-2 rounded-md bg-sos-soft px-3.5 py-2 text-xs font-medium text-sos-ink">
        <span>
          Đã chuyển chuyên viên dự phòng
          {request.backupNotifiedAt && ` lúc ${timeFmt.format(parseApiDate(request.backupNotifiedAt))}`}
        </span>
        <span>
          Đánh dấu quá hạn sau <b className="tabular-nums">{clock(sla.msToOverdue ?? 0)}</b>
        </span>
      </p>
    )
  }
  if (sla.phase === "OVERDUE") {
    return (
      <p role="alert" className="flex flex-wrap justify-between gap-2 rounded-md bg-sos px-3.5 py-2 text-xs font-semibold text-white">
        <span>
          Quá hạn tiếp nhận · đã chờ <span className="tabular-nums">{clock(sla.elapsedMs)}</span>
        </span>
        {request.escalatedToSupervisorAt && (
          <span className="tabular-nums">Đã báo đầu mối trường lúc {timeFmt.format(parseApiDate(request.escalatedToSupervisorAt))}</span>
        )}
      </p>
    )
  }
  if (sla.phase === "OUT_OF_HOURS") {
    return (
      <p className="rounded-md bg-surface-low px-3.5 py-2 text-xs font-medium text-muted-foreground">
        Gửi ngoài giờ phục vụ: không cam kết theo dõi theo thời gian thực. Ca kế tiếp tiếp nhận khi bắt đầu ca.
      </p>
    )
  }
  return null
}

// ----------------------------- Sinh viên & cuộc gọi ------------------

function StudentCard({ request }: { request: RequestDetail }) {
  const s = request.student
  const phone = request.contactPhone ?? s.phoneNumber
  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-line p-4">
      <div>
        <SectionLabel>Sinh viên</SectionLabel>
        <p className="text-sm font-semibold" translate="no">
          {s.fullName}
        </p>
        <p className="text-xs text-muted-foreground">
          MSSV <span translate="no">{s.studentCode}</span> · {s.isPhoneVerified ? "SĐT đã xác minh" : "SĐT chưa xác minh"}
        </p>
        {request.contactPhone && request.contactPhone !== s.phoneNumber && (
          <p className="mt-1 text-xs font-medium text-secondary-ink">Sinh viên cung cấp số khác: {request.contactPhone}</p>
        )}
        {request.latitude != null && request.longitude != null && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-low px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <MapPin aria-hidden className="size-3.5 shrink-0 text-sos" />
              <span>Vị trí khẩn cấp (GPS):</span>
              <span className="font-medium text-foreground tabular-nums" translate="no">
                {request.latitude.toFixed(5)}, {request.longitude.toFixed(5)}
              </span>
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${request.latitude},${request.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1 rounded px-2 font-medium text-primary hover:bg-primary-soft/50 hover:underline"
            >
              Xem trên bản đồ
              <ExternalLink aria-hidden className="size-3" />
            </a>
          </div>
        )}
      </div>
      {phone ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-low px-3 py-2">
            <span className="text-sm font-semibold text-foreground tabular-nums" translate="no">
              {phone}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(phone)
                toast.success("Đã sao chép số điện thoại.")
              }}
              aria-label={`Sao chép số điện thoại ${phone}`}
              className={buttonClass.rowQuiet}
            >
              <Copy aria-hidden className="mr-1.5 size-3.5" />
              Sao chép
            </button>
          </div>
          <a href={`tel:${phone}`} className={cn(buttonClass.primary, "w-full")}>
            <Phone aria-hidden className="size-4" />
            Gọi sinh viên
          </a>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Chưa có số điện thoại.</p>
      )}
    </div>
  )
}

function CallLogForm({ request, canLog }: { request: RequestDetail; canLog: boolean }) {
  const [result, setResult] = useState<CallResult>("ANSWERED")
  const [note, setNote] = useState("")
  const save = useRequestMutation(
    request.requestId,
    () => (USE_BACKEND ? counselorSosApi.logStudentCall(request.requestId, { result, note }) : mockCounselorApi.logStudentCall(request.requestId, { result, note })),
    () => {
      setNote("")
      toast.success("Đã lưu nhật ký cuộc gọi.")
    },
  )
  const calls = request.callLogs.filter((c) => c.targetType === "STUDENT")

  return (
    <form
      className="space-y-3 rounded-xl border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate(undefined)
      }}
    >
      <SectionLabel className="mb-0">Ghi kết quả gọi sinh viên</SectionLabel>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)_auto] md:items-end">
        <Field id="call-result" label="Kết quả">
          <select
            id="call-result"
            value={result}
            onChange={(e) => setResult(e.target.value as CallResult)}
            disabled={!canLog}
            className={selectClass}
          >
            {Object.entries(CALL_RESULT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field id="call-note" label="Ghi chú ngắn">
          <input
            id="call-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={!canLog}
            autoComplete="off"
            placeholder="Tình trạng ban đầu, bước tiếp theo…"
            className={controlClass}
          />
        </Field>
        <button type="submit" disabled={!canLog || save.isPending} className={buttonClass.quiet}>
          {save.isPending ? "Đang lưu…" : "Lưu kết quả"}
        </button>
      </div>
      {!canLog && request.status !== "CLOSED" && <p className="text-xs text-muted-foreground">Bấm “Đã tiếp nhận” để ghi kết quả gọi.</p>}
      {save.error && <Notice tone="error">{save.error.message}</Notice>}
      {calls.length > 0 && (
        <ul className="space-y-1 border-t border-line pt-2 text-xs text-muted-foreground">
          {calls.map((c) => (
            <li key={c.callId}>
              <span className="tabular-nums">{timeFmt.format(parseApiDate(c.calledAt))}</span> ·{" "}
              <span className={cn("font-medium", c.result === "ANSWERED" ? "text-primary" : "text-foreground")}>{CALL_RESULT_LABEL[c.result]}</span>
              {c.note && ` · ${c.note}`}
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}

// ----------------------------- Cảnh báo người liên hệ ----------------

function responseOf(a: EmergencyAlertView): { text: string; tone: string } {
  if (a.deliveryStatus === "BLOCKED" || a.deliveryStatus === "CANCELLED") return { text: "Không còn quyền nhận", tone: "text-muted-foreground" }
  if (a.recipientAck) {
    if (a.canHelp === false) return { text: "Đã xác nhận · không thể hỗ trợ", tone: "text-secondary-ink" }
    return { text: a.canHelp ? "Đã xác nhận · có thể hỗ trợ" : "Đã xác nhận", tone: "text-primary" }
  }
  if (a.isResponseOverdue) return { text: "Quá hạn phản hồi", tone: "text-sos-ink" }
  return { text: "Chưa phản hồi", tone: "text-amber-800" }
}

function AlertsTable({ request, canSend }: { request: RequestDetail; canSend: boolean }) {
  const priorityOf = (a: EmergencyAlertView) => {
    if (a.recipientType === "SCHOOL_FOCAL_POINT") return a.sharingBasis === "EXCEPTION" ? "Trường · ngoại lệ" : "Đầu mối trường"
    const priority = a.contactPriority ?? request.student.contacts.find((x) => x.contactId === a.contactId)?.priority
    return priority === 1 ? "Chính" : priority === 2 ? "Dự phòng" : "Người liên hệ"
  }

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-low px-4 py-2">
        <SectionLabel className="mb-0">Cảnh báo người liên hệ</SectionLabel>
        {canSend && (
          <Link
            href={`/alerts/new?student=${request.studentId}&request=${request.requestId}`}
            className="inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft"
          >
            Gửi thêm cảnh báo
          </Link>
        )}
      </div>
      {request.alerts.length === 0 ? (
        <p className="px-4 py-3 text-[13px] text-muted-foreground">Chưa gửi cảnh báo cho người liên hệ nào.</p>
      ) : (
        <div className="overflow-x-auto overscroll-x-contain">
          <SlidingTableHover>
          <table className="w-full min-w-[520px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2 font-semibold">Người nhận</th>
                <th scope="col" className="px-4 py-2 font-semibold">Thứ tự</th>
                <th scope="col" className="px-4 py-2 font-semibold">Trạng thái gửi</th>
                <th scope="col" className="px-4 py-2 font-semibold">Phản hồi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {request.alerts.map((a) => {
                const resp = responseOf(a)
                return (
                  <tr key={a.alertId}>
                    <td className="px-4 py-2 font-medium" translate="no">
                      {a.recipientLabel}
                    </td>
                    <td className="px-4 py-2">{priorityOf(a)}</td>
                    <td className="px-4 py-2">
                      <DeliveryStatusText status={a.deliveryStatus} />
                    </td>
                    <td className={cn("px-4 py-2 font-medium", resp.tone)}>{resp.text}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </SlidingTableHover>
        </div>
      )}
    </div>
  )
}

function ActionLog({ request }: { request: RequestDetail }) {
  const [expanded, setExpanded] = useState(false)
  const entries = [
    { key: "created", at: request.createdAt, text: request.source === "STUDENT_SOS" ? "Sự kiện được tạo, gửi thông báo đẩy đến trực chính" : "Sự kiện được tạo" },
    ...request.actions.map((a) => ({
      key: `a${a.actionId}`,
      at: a.performedAt,
      text: `${ACTION_LABEL[a.actionType] ?? a.actionType} · ${a.performer.fullName}${a.note ? ` — ${a.note}` : ""}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const visible = expanded ? entries : entries.slice(0, 4)

  return (
    <div className="rounded-xl border border-line bg-surface-low/50 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <SectionLabel className="mb-0">Nhật ký hành động ({entries.length})</SectionLabel>
        {entries.length > 4 && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs font-semibold text-primary hover:underline">
            {expanded ? "Thu gọn" : `Xem toàn bộ (${entries.length})`}
          </button>
        )}
      </div>
      <ol className="space-y-1.5 text-[13px]">
        {visible.map((e) => (
          <li key={e.key} className="flex gap-2">
            <span className="w-24 shrink-0 text-xs text-muted-foreground tabular-nums">{dateTimeFmt.format(parseApiDate(e.at))}</span>
            <span className="min-w-0">{e.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

// ----------------------------- Hộp thoại ------------------------------

type DialogProps = { request: RequestDetail; onClose: () => void; onDone: (msg: string) => void }

const textareaClass = cn(controlClass, "h-auto min-h-24 py-2.5")

function HandoverDialog({ request, onClose, onDone }: DialogProps) {
  const ready = useCounselorReady()
  const me = useAuthStore(selectCounselorId)
  const counselors = useQuery({
    enabled: ready,
    queryKey: USE_BACKEND ? COUNSELOR_SOS_HANDOVER_CANDIDATES_QUERY_KEY : ["counselors"],
    queryFn: () => (USE_BACKEND ? counselorSosApi.handoverCandidates() : mockCounselorApi.listCounselors()),
  })
  const others = (counselors.data ?? []).filter((c) => c.counselorId !== me)
  const [to, setTo] = useState<number | null>(null)
  const [note, setNote] = useState("")
  const target = to ?? others[0]?.counselorId ?? null
  const save = useRequestMutation(
    request.requestId,
    () =>
      USE_BACKEND
        ? counselorSosApi.handover(request.requestId, { toCounselorId: target ?? 0, note })
        : mockCounselorApi.handover(request.requestId, { toCounselorId: target ?? 0, note }),
    () => {
      onDone(`Đã bàn giao cho ${others.find((c) => c.counselorId === target)?.fullName}.`)
      onClose()
    },
  )

  return (
    <ConfirmDialog
      open
      title="Bàn giao ca"
      description="Người nhận ca trở thành chuyên viên phụ trách sự kiện này."
      confirmLabel="Bàn giao"
      pending={save.isPending}
      confirmDisabled={!target}
      onConfirm={() => save.mutate(undefined)}
      onClose={onClose}
    >
      <Field id="handover-to" label="Người nhận ca">
        <select id="handover-to" value={target ?? ""} onChange={(e) => setTo(Number(e.target.value))} autoFocus className={selectClass}>
          {others.map((c) => (
            <option key={c.counselorId} value={c.counselorId}>
              {/* Kèm chuyên môn để phân biệt chuyên viên trùng tên */}
              {"specialization" in c && c.specialization ? `${c.fullName} · ${c.specialization}` : c.fullName}
            </option>
          ))}
        </select>
      </Field>
      <Field id="handover-note" label="Tình trạng hiện tại" error={save.error?.fieldErrors?.note?.[0]}>
        <textarea
          {...describedBy("handover-note", save.error?.fieldErrors?.note?.[0])}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Đã làm gì, còn việc gì cần theo dõi…"
          className={textareaClass}
        />
      </Field>
      {save.error && !save.error.fieldErrors && <Notice tone="error">{save.error.message}</Notice>}
    </ConfirmDialog>
  )
}

function FalseSosDialog({ request, onClose, onDone }: DialogProps) {
  const [reason, setReason] = useState("")
  const [sendCorrection, setSendCorrection] = useState(request.alerts.length > 0)
  const save = useRequestMutation(
    request.requestId,
    () =>
      USE_BACKEND
        ? counselorSosApi.markFalseSos(request.requestId, { reason })
        : mockCounselorApi.markFalseSos(request.requestId, { reason, sendCorrection }),
    () => {
      onDone("Đã đánh dấu bấm nhầm. Ghi kết quả và kết thúc sự kiện như thường.")
      onClose()
    },
  )
  const err = save.error?.fieldErrors?.reason?.[0]

  return (
    <ConfirmDialog
      open
      title="Đánh dấu bấm nhầm"
      description="Chỉ đánh dấu sau khi đã liên lạc được và xác nhận sinh viên an toàn."
      confirmLabel="Đánh dấu"
      pending={save.isPending}
      onConfirm={() => save.mutate(undefined)}
      onClose={onClose}
    >
      <Field id="false-reason" label="Căn cứ xác định bấm nhầm" error={err}>
        <textarea
          {...describedBy("false-reason", err)}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: đã gọi, sinh viên xác nhận bấm nhầm khi để điện thoại trong túi…"
          autoFocus
          className={textareaClass}
        />
      </Field>
      {request.alerts.length > 0 &&
        (USE_BACKEND ? (
          <Notice tone="info">
            Hệ thống sẽ tự động gửi thông báo đính chính tới <b>{request.alerts.length}</b> người đã nhận cảnh báo.
          </Notice>
        ) : (
          <label className="flex items-start gap-2.5 text-[13px]">
            <input type="checkbox" checked={sendCorrection} onChange={(e) => setSendCorrection(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
            Gửi đính chính tới {request.alerts.length} người đã nhận cảnh báo
          </label>
        ))}
      {/* Lỗi nghiệp vụ từ backend (vd. chưa ghi cuộc gọi với sinh viên) phải hiện ngay trong hộp thoại */}
      {save.error && !err && <Notice tone="error">{save.error.message}</Notice>}
    </ConfirmDialog>
  )
}

function CloseDialog({ request, me, onClose, onDone }: DialogProps & { me: ID | null }) {
  const [note, setNote] = useState("")
  const [noteError, setNoteError] = useState<string | undefined>()
  const blockers = getCloseBlockers(request, { resolutionNote: note }, me).filter((b) => b !== "MISSING_RESOLUTION")
  const save = useRequestMutation(
    request.requestId,
    () =>
      USE_BACKEND
        ? counselorSosApi.close(request.requestId, { resolutionNote: note })
        : mockCounselorApi.close(request.requestId, { resolutionNote: note }),
    () => {
      onDone("Đã kết thúc sự kiện.")
      onClose()
    },
  )

  return (
    <ConfirmDialog
      open
      title="Kết thúc sự kiện"
      description="Sau khi kết thúc, sự kiện chuyển sang mục “Đã kết thúc” và không nhận thêm thao tác."
      confirmLabel="Kết thúc"
      pending={save.isPending}
      confirmDisabled={blockers.length > 0}
      onConfirm={() => (note.trim() ? save.mutate(undefined) : setNoteError(CLOSE_BLOCKER_LABEL.MISSING_RESOLUTION))}
      onClose={onClose}
    >
      {blockers.length > 0 && (
        <ul role="alert" className="list-inside list-disc rounded-md bg-sos-soft px-3.5 py-2.5 text-[13px] font-medium text-sos-ink">
          {blockers.map((b) => (
            <li key={b}>{CLOSE_BLOCKER_LABEL[b]}</li>
          ))}
        </ul>
      )}
      <Field id="close-note" label="Kết quả xử lý" error={noteError} hint="Hoặc ghi rõ đã bàn giao cho đơn vị/người nào.">
        <textarea
          {...describedBy("close-note", noteError, "x")}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setNoteError(undefined)
          }}
          autoFocus
          className={textareaClass}
        />
      </Field>
      {save.error && <Notice tone="error">{save.error.message}</Notice>}
    </ConfirmDialog>
  )
}
