"use client"

import Link from "next/link"
import { Bell } from "lucide-react"
import { cn } from "@/lib/utils"
import { selectUnreadCount, useNotificationStore } from "@/stores"
import type { NotificationType } from "@/types"
import { EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

const relFmt = new Intl.RelativeTimeFormat("vi-VN", { numeric: "auto" })

function relative(iso: string) {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60_000)
  if (Math.abs(minutes) < 60) return relFmt.format(minutes, "minute")
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relFmt.format(hours, "hour")
  return relFmt.format(Math.round(hours / 24), "day")
}

const BAND: Record<NotificationType, string> = {
  SOS_INTERNAL: "border-l-coral",
  BACKUP_ESCALATION: "border-l-coral",
  OVERDUE_ESCALATION: "border-l-coral",
  CONTACT_ALERT: "border-l-lavender",
  RECONTACT_REMINDER: "border-l-lavender",
  APPOINTMENT: "border-l-mint",
}

export function NotificationsFeed() {
  const ready = useWorkspaceReady()
  const items = useNotificationStore((s) => s.items)
  const unread = useNotificationStore(selectUnreadCount)
  const markAllRead = useNotificationStore((s) => s.markAllRead)
  const latest = items.slice(0, 5)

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
            className="nb-label border border-edge bg-muted px-2 py-0.5 text-[10px] hover:bg-canary disabled:pointer-events-none disabled:opacity-50"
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
        <ul className="flex flex-col gap-2">
          {latest.map((n) => {
            const body = (
              <>
                <span className={cn("block truncate text-xs", n.readAt ? "font-medium text-muted-foreground" : "font-bold")}>
                  {!n.readAt && <span className="sr-only">Chưa đọc: </span>}
                  {n.title}
                </span>
                <span className="line-clamp-2 text-xs">{n.body}</span>
                <span className="nb-label mt-0.5 block text-[10px] text-muted-foreground">{relative(n.createdAt)}</span>
              </>
            )
            const box = cn(
              "block min-w-0 border-[1.5px] border-l-[6px] border-edge p-2",
              BAND[n.type],
              n.readAt ? "bg-canvas" : "bg-card shadow-[2px_2px_0_0_var(--edge)]",
            )
            return (
              <li key={n.notificationId}>
                {n.href ? (
                  <Link href={n.href} className={cn(box, "hover:bg-muted")}>
                    {body}
                  </Link>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
