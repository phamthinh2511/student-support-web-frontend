"use client"

import Link from "next/link"
import { PhoneCall } from "lucide-react"
import { useMemo } from "react"
import { CALL_RESULT_LABEL } from "@/lib/domain/labels"
import { mockRecontactAppointments } from "@/mocks"
import { useTicketQueueStore } from "@/stores"
import { EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

type Entry = { key: string; href: string; name: string; code: string; reason: string }

const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

export function RecontactPanel() {
  const ready = useWorkspaceReady()
  const byId = useTicketQueueStore((s) => s.byId)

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
    const fromAppointments = mockRecontactAppointments.map((a) => ({
      key: `a${a.appointmentId}`,
      href: `/appointments?focus=${a.appointmentId}`,
      name: a.student.fullName,
      code: a.student.studentCode,
      reason: `Vắng mặt buổi hẹn ngày ${dateFmt.format(new Date(a.startTime))}`,
    }))
    return [...fromRequests, ...fromAppointments]
  }, [ready, byId])

  return (
    <Panel id="recontact" title="Cần liên hệ lại" icon={PhoneCall} action={{ href: "/tickets?tab=recontact", label: "Mở" }}>
      {!ready ? (
        <SkeletonRows rows={2} className="h-14" />
      ) : entries.length === 0 ? (
        <EmptyState title="Không có ai cần liên hệ lại." />
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.slice(0, 5).map((e) => (
            <li key={e.key}>
              <Link
                href={e.href}
                className="flex min-w-0 items-start gap-2.5 border-[1.5px] border-edge bg-canvas p-2 shadow-[2px_2px_0_0_var(--edge)] hover:bg-lavender/40"
              >
                <span aria-hidden className="mt-1 size-3 shrink-0 border-2 border-edge bg-lavender" />
                <span className="min-w-0 text-xs">
                  <span className="block truncate font-bold">
                    {e.name}
                    <span className="ml-1.5 font-mono font-normal text-muted-foreground" translate="no">
                      {e.code}
                    </span>
                  </span>
                  <span className="nb-label mt-0.5 block truncate text-[10px] text-muted-foreground">{e.reason}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
