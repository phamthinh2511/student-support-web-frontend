"use client"

import Link from "next/link"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Hand, OctagonAlert, Phone } from "lucide-react"
import { useState } from "react"
import { getAckSla, type AckSlaPhase } from "@/lib/domain/sla"
import { ISSUE_GROUP_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import { USE_BACKEND } from "@/lib/api/http"
import { counselorSosApi, counselorSosDetailQueryKey, COUNSELOR_SOS_QUEUE_QUERY_KEY } from "@/lib/api/counselor-sos"
import { mockApi } from "@/mocks"
import { selectUser, useAckSla, useAuthStore, useSlaClockStore, useSortedQueue, useTicketQueueStore } from "@/stores"
import type { ApiError, RequestListItem } from "@/types"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

const LIMIT = 5

// Tham chiếu ổn định để useSortedQueue không tính lại vô ích.
const isOpen = (i: RequestListItem) => i.status !== "CLOSED" && !i.isFalseSOS

/** mm:ss, luôn dương. */
function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
}

export function PriorityQueue() {
  const ready = useWorkspaceReady()
  const queue = useSortedQueue(isOpen)
  const top = queue.slice(0, LIMIT)

  return (
    <Panel
      id="priority-queue"
      title="Hàng đợi can thiệp ưu tiên"
      description="Sắp theo mốc tiếp nhận SOS, cập nhật từng giây"
      icon={OctagonAlert}
      iconClassName="bg-sos-soft text-sos"
      aside={
        ready && (
          <Chip className="bg-surface-low text-[13px] leading-[18px]">
            <span className="tabular-nums">{queue.length}</span> sự kiện mở
          </Chip>
        )
      }
    >
      {!ready ? (
        <SkeletonRows rows={4} className="h-28 rounded-xl" />
      ) : top.length === 0 ? (
        <EmptyState title="Không có sự kiện đang mở." href="/tickets?tab=closed" linkLabel="Xem sự kiện đã kết thúc" />
      ) : (
        <>
          <PhaseAnnouncer items={top} />
          <ol className="@container flex flex-col gap-3">
            {top.map((item) => (
              <li key={item.requestId}>
                <QueueCard item={item} />
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted-foreground">
              Hiển thị {top.length} trên {queue.length} sự kiện
            </span>
            <Link href="/tickets" className="inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft">
              Mở toàn bộ hàng đợi
            </Link>
          </div>
        </>
      )}
    </Panel>
  )
}

/** Chỉ đọc lại khi số sự kiện quá hạn / chuyển dự phòng thay đổi, không phải mỗi giây. */
function PhaseAnnouncer({ items }: { items: RequestListItem[] }) {
  const summary = useSlaClockStore((s) => {
    let overdue = 0
    let backup = 0
    for (const i of items) {
      const phase = getAckSla(i, s.now, s.config).phase
      if (phase === "OVERDUE") overdue++
      if (phase === "BACKUP_ESCALATED") backup++
    }
    const parts = []
    if (overdue) parts.push(`${overdue} sự kiện quá hạn`)
    if (backup) parts.push(`${backup} sự kiện đã chuyển dự phòng`)
    return parts.join(", ")
  })
  return (
    <p aria-live="polite" className="sr-only">
      {summary}
    </p>
  )
}

/** Dải màu trái + chip trạng thái theo mốc SLA (SOS) hoặc theo trạng thái xử lý. */
function toneOf(item: RequestListItem, phase: AckSlaPhase): { band: string; chip: string } {
  switch (phase) {
    case "OVERDUE":
      return { band: "bg-sos", chip: "bg-sos text-white motion-safe:animate-sos-pulse" }
    case "BACKUP_ESCALATED":
      return { band: "bg-sos", chip: "bg-sos-soft text-sos-ink" }
    case "ON_TIME":
      return { band: "bg-sos/60", chip: "bg-sos-soft text-sos-ink" }
    case "OUT_OF_HOURS":
      return { band: "bg-outline-variant", chip: "bg-surface-container text-muted-foreground" }
  }
  if (item.status === "NEED_RECONTACT") return { band: "bg-secondary", chip: "bg-secondary-soft text-secondary-ink" }
  if (item.status === "ACKNOWLEDGED" || item.status === "IN_PROGRESS") return { band: "bg-primary", chip: "bg-primary-soft text-accent-foreground" }
  return { band: "bg-outline-variant", chip: "bg-surface-container text-muted-foreground" }
}

function QueueCard({ item }: { item: RequestListItem }) {
  const sla = useAckSla(item)
  const tone = toneOf(item, sla.phase)

  let phaseLabel: React.ReactNode
  switch (sla.phase) {
    case "OVERDUE":
      phaseLabel = <>Quá hạn, đã chờ <Clock>{clock(sla.elapsedMs)}</Clock></>
      break
    case "BACKUP_ESCALATED":
      phaseLabel = <>Đã chuyển dự phòng, còn <Clock>{clock(sla.msToOverdue ?? 0)}</Clock></>
      break
    case "ON_TIME":
      phaseLabel = <>Chờ tiếp nhận, còn <Clock>{clock(sla.msToBackup ?? 0)}</Clock></>
      break
    case "OUT_OF_HOURS":
      phaseLabel = <>SOS ngoài giờ</>
      break
    default:
      phaseLabel = <>{REQUEST_STATUS_LABEL[item.status]}</>
  }

  const meta = [
    item.issueGroup && ISSUE_GROUP_LABEL[item.issueGroup],
    item.assignedTo ? `Phụ trách: ${item.assignedTo.fullName}` : "Chưa có người nhận",
    item.student.phoneNumber && `SĐT: ${item.student.phoneNumber}`,
    item.hasMisclickNote && !item.isFalseSOS && "SV báo bấm nhầm",
    (item.alertSummary.canHelp ?? 0) > 0
      ? "Có người thân hỗ trợ"
      : (item.alertSummary.cannotHelp ?? 0) > 0 && "Người thân chưa hỗ trợ được",
    item.unreadStudentUpdates > 0 && `${item.unreadStudentUpdates} cập nhật mới từ SV`,
    item.alertSummary.failed > 0 && `${item.alertSummary.failed} cảnh báo gửi lỗi`,
  ].filter(Boolean) as string[]

  return (
    <article
      aria-labelledby={`req-${item.requestId}`}
      className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-xl border border-line bg-card py-4 pr-4 pl-6 transition-shadow duration-150 ease-[var(--ease-out)] hover:shadow-raised @2xl:flex-row @2xl:items-center"
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", tone.band)} />
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip className={tone.chip}>{phaseLabel}</Chip>
          <Chip>
            {item.source === "STUDENT_SOS" || !item.severityLevel
              ? REQUEST_SOURCE_LABEL[item.source]
              : SEVERITY_LABEL[item.severityLevel]}
          </Chip>
          <Chip className="border border-line bg-card tabular-nums">
            <span translate="no">{item.requestCode}</span>
          </Chip>
          {item.student.faculty && <span className="text-xs text-muted-foreground">{item.student.faculty}</span>}
        </div>
        <h3 id={`req-${item.requestId}`} className="truncate text-base font-semibold">
          {item.student.fullName}
          <span className="ml-2 text-xs font-medium text-muted-foreground tabular-nums" translate="no">
            MSSV {item.student.studentCode}
          </span>
        </h3>
        {item.descriptionPreview && <p className="line-clamp-2 text-sm text-muted-foreground">{item.descriptionPreview}</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {meta.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </p>
      </div>
      <CardActions item={item} />
    </article>
  )
}

function CardActions({ item }: { item: RequestListItem }) {
  const user = useAuthStore(selectUser)
  const inFlight = useTicketQueueStore((s) => !!s.ackInFlight[item.requestId])
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const canAck = item.source === "STUDENT_SOS" && !item.acknowledgedAt && item.status !== "CLOSED" && !!user?.counselorId

  // US31: optimistic "Đã tiếp nhận", hoàn tác khi BE trả 409.
  const ack = useMutation<Pick<RequestListItem, "status" | "acknowledgedAt" | "updatedAt">, ApiError, number, () => void>({
    mutationFn: async (id: number) => {
      if (USE_BACKEND) {
        const res = await counselorSosApi.acknowledge(id)
        return res.listItem
      }
      const res = await mockApi.acknowledge(id)
      return res.request
    },
    onMutate: (id) => {
      setError(null)
      const queue = useTicketQueueStore.getState()
      return queue.beginAcknowledge(id, { counselorId: user!.counselorId!, fullName: user!.displayName })
    },
    onError: (err, id, rollback) => {
      rollback?.()
      setError(`${err.message} Tải lại hàng đợi để xem người phụ trách.`)
      if (err.code === "ALREADY_ACKNOWLEDGED") {
        void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
        void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(id) })
      }
    },
    onSuccess: (updated, id) => {
      // Giữ assignedTo dạng CounselorSummary đã đặt lúc optimistic; BE chỉ trả ID.
      useTicketQueueStore.getState().finishAcknowledge(id, {
        status: updated.status,
        acknowledgedAt: updated.acknowledgedAt,
        updatedAt: updated.updatedAt,
      })
      void qc.invalidateQueries({ queryKey: ["request", id] })
      void qc.invalidateQueries({ queryKey: COUNSELOR_SOS_QUEUE_QUERY_KEY })
      void qc.invalidateQueries({ queryKey: counselorSosDetailQueryKey(id) })
    },
  })

  return (
    <div className="flex shrink-0 flex-col items-start gap-2 @2xl:items-end">
      <div className="flex flex-wrap items-center gap-2">
        {canAck && (
          <button
            type="button"
            onClick={() => ack.mutate(item.requestId)}
            disabled={inFlight}
            aria-label={`Tiếp nhận ${item.requestCode} của ${item.student.fullName}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-card transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover enabled:active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-progress disabled:opacity-70"
          >
            <Hand aria-hidden className="size-4" />
            {inFlight ? "Đang tiếp nhận…" : "Tiếp nhận"}
          </button>
        )}
        {item.student.phoneNumber && (
          <a
            href={`tel:${item.student.phoneNumber}`}
            aria-label={`Gọi sinh viên ${item.student.fullName} (${item.student.phoneNumber})`}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border-[1.5px] border-secondary px-3 text-[13px] font-semibold text-secondary transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-secondary-soft active:scale-[0.98] motion-reduce:active:scale-100"
          >
            <Phone aria-hidden className="size-4" />
            Gọi SV
          </a>
        )}
        <Link
          href={item.source === "NORMAL" ? `/requests?id=${item.requestId}` : `/tickets?id=${item.requestId}`}
          aria-label={`Xem chi tiết ${item.requestCode} của ${item.student.fullName}`}
          className="inline-flex h-10 items-center rounded-md px-3 text-[13px] font-medium text-muted-foreground transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)] hover:bg-surface-low hover:text-foreground active:scale-[0.98] motion-reduce:active:scale-100"
        >
          Chi tiết
        </Link>
      </div>
      <p aria-live="polite" className="max-w-72 text-xs font-medium text-sos-ink empty:hidden">
        {error}
      </p>
    </div>
  )
}

function Clock({ children }: { children: React.ReactNode }) {
  return <span className="font-semibold tabular-nums">{children}</span>
}
