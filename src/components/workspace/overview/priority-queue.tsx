"use client"

import Link from "next/link"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Hand, OctagonAlert, Phone } from "lucide-react"
import { useState } from "react"
import { getAckSla, type AckSlaPhase } from "@/lib/domain/sla"
import { ISSUE_GROUP_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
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
      iconClassName="text-coral-ink"
      aside={
        ready && (
          <Chip className="bg-coral-soft text-xs text-coral-ink">
            <span className="font-mono tabular-nums">{queue.length}</span> sự kiện mở
          </Chip>
        )
      }
    >
      {!ready ? (
        <SkeletonRows rows={4} className="h-28" />
      ) : top.length === 0 ? (
        <EmptyState title="Không có sự kiện đang mở." href="/tickets?tab=closed" linkLabel="Xem sự kiện đã kết thúc" />
      ) : (
        <>
          <PhaseAnnouncer items={top} />
          <ol className="flex flex-col gap-4">
            {top.map((item) => (
              <li key={item.requestId}>
                <QueueCard item={item} />
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-edge pt-3">
            <span className="nb-label text-[11px] text-muted-foreground">
              Hiển thị {top.length} trên {queue.length} sự kiện
            </span>
            <Link href="/tickets" className="nb-label text-xs underline decoration-2 underline-offset-4 hover:bg-canary">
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
      return { band: "border-l-coral", chip: "bg-coral motion-safe:animate-sos-pulse" }
    case "BACKUP_ESCALATED":
      return { band: "border-l-coral", chip: "bg-coral-soft text-coral-ink" }
    case "ON_TIME":
      return { band: "border-l-canary", chip: "bg-canary" }
    case "OUT_OF_HOURS":
      return { band: "border-l-muted-foreground", chip: "bg-muted" }
  }
  if (item.status === "NEED_RECONTACT") return { band: "border-l-lavender", chip: "bg-lavender" }
  if (item.status === "ACKNOWLEDGED" || item.status === "IN_PROGRESS") return { band: "border-l-cyan", chip: "bg-cyan" }
  return { band: "border-l-muted-foreground", chip: "bg-muted" }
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
    item.unreadStudentUpdates > 0 && `${item.unreadStudentUpdates} cập nhật mới từ SV`,
    item.alertSummary.failed > 0 && `${item.alertSummary.failed} cảnh báo gửi lỗi`,
  ].filter(Boolean) as string[]

  return (
    <article
      aria-labelledby={`req-${item.requestId}`}
      className={cn(
        "nb-border-sm nb-shadow flex flex-col justify-between gap-4 border-l-8 bg-canvas p-4 lg:flex-row lg:items-center",
        tone.band,
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip className={tone.chip}>{phaseLabel}</Chip>
          <Chip className="bg-muted">
            {item.source === "STUDENT_SOS" || !item.severityLevel
              ? REQUEST_SOURCE_LABEL[item.source]
              : SEVERITY_LABEL[item.severityLevel]}
          </Chip>
          <Chip className="bg-card font-mono">
            <span translate="no">{item.requestCode}</span>
          </Chip>
          {item.student.faculty && <span className="text-xs text-muted-foreground">{item.student.faculty}</span>}
        </div>
        <h3 id={`req-${item.requestId}`} className="truncate text-base font-bold">
          {item.student.fullName}
          <span className="ml-2 font-mono text-xs font-bold text-muted-foreground" translate="no">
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
  const ack = useMutation({
    mutationFn: (id: number) => mockApi.acknowledge(id),
    onMutate: (id) => {
      setError(null)
      const queue = useTicketQueueStore.getState()
      return { rollback: queue.beginAcknowledge(id, { counselorId: user!.counselorId!, fullName: user!.displayName }) }
    },
    onError: (err: ApiError, _id, ctx) => {
      ctx?.rollback()
      setError(`${err.message} Tải lại hàng đợi để xem người phụ trách.`)
    },
    onSuccess: (res, id) => {
      // Giữ assignedTo dạng CounselorSummary đã đặt lúc optimistic; BE chỉ trả ID.
      const { status, acknowledgedAt, updatedAt } = res.request
      useTicketQueueStore.getState().finishAcknowledge(id, { status, acknowledgedAt, updatedAt })
      void qc.invalidateQueries({ queryKey: ["request", id] })
    },
  })

  return (
    <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
      <div className="flex flex-wrap items-center gap-2">
        {canAck && (
          <button
            type="button"
            onClick={() => ack.mutate(item.requestId)}
            disabled={inFlight}
            className="nb-border-sm nb-shadow-sm nb-press nb-label inline-flex items-center gap-1 bg-canary px-3 py-1.5 text-xs disabled:pointer-events-none disabled:opacity-60"
          >
            <Hand aria-hidden className="size-3.5" strokeWidth={2.5} />
            {inFlight ? "Đang tiếp nhận…" : "Tiếp nhận"}
          </button>
        )}
        {item.student.phoneNumber && (
          <a
            href={`tel:${item.student.phoneNumber}`}
            className="nb-border-sm nb-shadow-sm nb-press nb-label inline-flex items-center gap-1 bg-card px-2.5 py-1.5 text-xs"
          >
            <Phone aria-hidden className="size-3.5" strokeWidth={2.5} />
            Gọi SV
          </a>
        )}
        <Link
          href={`/tickets/${item.requestId}`}
          className="nb-border-sm nb-shadow-sm nb-press nb-label bg-muted px-2.5 py-1.5 text-xs"
        >
          Chi tiết
        </Link>
      </div>
      <p aria-live="polite" className="max-w-72 text-xs font-semibold text-coral-ink empty:hidden">
        {error}
      </p>
    </div>
  )
}

function Clock({ children }: { children: React.ReactNode }) {
  return <span className="font-mono tabular-nums">{children}</span>
}
