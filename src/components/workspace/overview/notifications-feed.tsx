"use client"

import Link from "next/link"
import { Bell } from "lucide-react"
import { USE_BACKEND } from "@/lib/api/http"
import { parseApiTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { selectUnreadCount, useNotificationStore } from "@/stores"
import type { NotificationType } from "@/types"
import { EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

const relFmt = new Intl.RelativeTimeFormat("vi-VN", { numeric: "auto" })

function relative(iso: string) {
  const minutes = Math.round((parseApiTime(iso) - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60) return relFmt.format(minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relFmt.format(hours, "hour")
  return relFmt.format(Math.round(hours / 24), "day")
}

const BAND: Record<NotificationType, string> = {
  SOS_INTERNAL: "bg-sos",
  BACKUP_ESCALATION: "bg-sos",
  OVERDUE_ESCALATION: "bg-sos",
  CONTACT_ALERT: "bg-secondary",
  RECONTACT_REMINDER: "bg-secondary",
  APPOINTMENT: "bg-primary",
}

export function NotificationsFeed() {
  const ready = useWorkspaceReady()
  const items = useNotificationStore((s) => s.items)
  const unread = useNotificationStore(selectUnreadCount)
  const markAllRead = useNotificationStore((s) => s.markAllRead)
  const latest = items.slice(0, 5)
  // Ở chế độ BE thật chưa có feed thông báo riêng -> ẩn panel rỗng khỏi cột phải.
  if (USE_BACKEND && latest.length === 0) return null

  return (
    <Panel
      id="notifications"
      title="Thông báo"
      icon={Bell}
      aside={
        ready && (
          <button
            type="button"
            onClick={markAllRead}
            disabled={unread === 0}
            className="inline-flex min-h-9 items-center rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft disabled:pointer-events-none disabled:text-outline"
          >
            Đánh dấu đã đọc
          </button>
        )
      }
    >
      {!ready ? (
        <SkeletonRows rows={3} className="h-16" />
      ) : latest.length === 0 ? (
        <EmptyState title="Chưa có thông báo." />
      ) : (
        <ul className="flex flex-col gap-1">
          {latest.map((n) => {
            const body = (
              <>
                <span className={cn("block truncate text-sm", n.readAt ? "font-medium text-muted-foreground" : "font-semibold")}>
                  {!n.readAt && <span className="sr-only">Chưa đọc: </span>}
                  {n.title}
                </span>
                <span className="line-clamp-2 text-[13px] leading-[18px] text-muted-foreground">{n.body}</span>
                <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">{relative(n.createdAt)}</span>
              </>
            )
            const box = cn("relative block min-w-0 rounded-lg py-2.5 pr-2.5 pl-4", n.readAt ? "" : "bg-surface-low")
            return (
              <li key={n.notificationId}>
                {n.href ? (
                  <Link href={n.href} className={cn(box, "transition-colors hover:bg-surface-container")}>
                    <span aria-hidden className={cn("absolute top-3 bottom-3 left-1.5 w-1 rounded-full", BAND[n.type], n.readAt && "opacity-40")} />
                    {body}
                  </Link>
                ) : (
                  <div className={box}>
                    <span aria-hidden className={cn("absolute top-3 bottom-3 left-1.5 w-1 rounded-full", BAND[n.type], n.readAt && "opacity-40")} />
                    {body}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
