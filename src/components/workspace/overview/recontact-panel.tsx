"use client"

import Link from "next/link"
import { PhoneCall } from "lucide-react"
import { useMemo } from "react"
import { CALL_RESULT_LABEL } from "@/lib/domain/labels"
import { useTicketQueueStore } from "@/stores"
import { EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointmentsQuery } from "./use-today-appointments"

type Entry = { key: string; href: string; name: string; code: string; reason: string }

const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

export function RecontactPanel() {
  const ready = useWorkspaceReady()
  const byId = useTicketQueueStore((s) => s.byId)
  const appointments = useTodayAppointmentsQuery().data

  const entries = useMemo<Entry[]>(() => {
    if (!ready) return []
    const fromRequests = Object.values(byId)
      .filter((r) => r.status === "NEED_RECONTACT")
      .map((r) => ({
        key: `r${r.requestId}`,
        href: `/tickets/${r.requestId}`,
        name: r.student.fullName,
        code: r.requestCode,
        reason: r.lastCallResult ? `Cuộc gọi gần nhất: ${CALL_RESULT_LABEL[r.lastCallResult]}` : "Người nhận chưa phản hồi cảnh báo",
      }))
    // Cùng điều kiện với mục "Cần liên hệ lại" ở trang Lịch hẹn
    const fromAppointments = (appointments ?? []).filter((a) => a.status === "NO_SHOW" && !a.recontacted).map((a) => ({
      key: `a${a.appointmentId}`,
      href: `/appointments?focus=${a.appointmentId}`,
      name: a.student.fullName,
      code: a.student.studentCode,
      reason: `Vắng mặt buổi hẹn ngày ${dateFmt.format(new Date(a.startTime))}`,
    }))
    return [...fromRequests, ...fromAppointments]
  }, [ready, byId, appointments])

  return (
    <Panel id="recontact" title="Cần liên hệ lại" icon={PhoneCall} iconClassName="bg-secondary-soft text-secondary-ink" action={{ href: "/tickets?tab=recontact", label: "Mở" }}>
      {!ready ? (
        <SkeletonRows rows={2} className="h-14" />
      ) : entries.length === 0 ? (
        <EmptyState title="Không có ai cần liên hệ lại." />
      ) : (
        <ul className="-mx-2.5 flex flex-col">
          {entries.slice(0, 5).map((e) => (
            <li key={e.key}>
              <Link
                href={e.href}
                className="flex min-h-12 min-w-0 items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-surface-low"
              >
                <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-secondary" />
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-semibold">
                    {e.name}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground tabular-nums" translate="no">
                      {e.code}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">{e.reason}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
