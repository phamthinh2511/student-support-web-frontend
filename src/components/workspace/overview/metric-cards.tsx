"use client"

import Link from "next/link"
import { CalendarDays, PhoneCall, Siren, UserRoundCheck, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { mockRecontactAppointments } from "@/mocks"
import { selectCounselorId, useAuthStore, useQueueCounters, useSlaClockStore } from "@/stores"
import { useWorkspaceReady } from "../workspace-providers"
import { useTodayAppointments } from "./use-today-appointments"

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })

type Metric = {
  key: string
  label: string
  value: number
  caption: string
  footer: [React.ReactNode, React.ReactNode?]
  href: string
  icon: LucideIcon
  tone: string
}

export function MetricCards() {
  const ready = useWorkspaceReady()
  const c = useQueueCounters(useAuthStore(selectCounselorId))
  const cfg = useSlaClockStore((s) => s.config)
  const today = useTodayAppointments()

  // Selector trả về chính phần tử trong mảng nên chỉ re-render khi "ca kế tiếp" đổi, không phải mỗi giây.
  const next = useSlaClockStore((s) =>
    today.find((a) => Date.parse(a.startTime) > s.now && (a.status === "CONFIRMED" || a.status === "PENDING")),
  )
  const needsNote = today.filter((a) => a.needsSessionNote).length
  const noShow = ready ? mockRecontactAppointments.length : 0

  const metrics: Metric[] = [
    {
      key: "sos",
      label: "SOS cần tiếp nhận",
      value: c.sosPending + c.overdue,
      caption: `Chuyển dự phòng sau ${cfg.backupEscalationMinutes} phút, quá hạn sau ${cfg.overdueMinutes} phút`,
      footer: [<Pill key="o">{c.overdue} quá hạn</Pill>, <span key="go" className="underline">Xử lý ngay</span>],
      href: "/tickets?tab=sos",
      icon: Siren,
      tone: "bg-coral",
    },
    {
      key: "today",
      label: "Lịch hẹn hôm nay",
      value: today.length,
      caption: "Gồm cả buổi bạn thay",
      footer: [
        next ? `Ca kế tiếp: ${timeFmt.format(new Date(next.startTime))}` : "Không còn ca sắp tới",
        needsNote > 0 ? `${needsNote} chưa ghi phiên` : undefined,
      ],
      href: "/appointments",
      icon: CalendarDays,
      tone: "bg-mint",
    },
    {
      key: "mine",
      label: "Đang phụ trách",
      value: c.mineActive,
      caption: "Sự kiện bạn đã nhận, chưa kết thúc",
      footer: [`${c.normalPending} yêu cầu thường đang chờ`],
      href: "/tickets?tab=mine",
      icon: UserRoundCheck,
      tone: "bg-canary",
    },
    {
      key: "recontact",
      label: "Cần liên hệ lại",
      value: c.needRecontact + noShow,
      caption: "Người nhận chưa phản hồi hoặc sinh viên vắng hẹn",
      footer: [`${c.needRecontact} sự kiện`, `${noShow} vắng hẹn`],
      href: "/tickets?tab=recontact",
      icon: PhoneCall,
      tone: "bg-lavender",
    },
  ]

  return (
    <section aria-label="Chỉ số trong ngày" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((m) => (
        <Link
          key={m.key}
          href={m.href}
          className={cn("nb-border-lg nb-shadow-md nb-press flex min-w-0 flex-col justify-between p-4", m.tone)}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="nb-label text-[11px] tracking-wider">{m.label}</span>
            <span className="nb-border-sm nb-shadow-sm grid size-8 shrink-0 place-items-center bg-card">
              <m.icon aria-hidden className="size-4" strokeWidth={2.5} />
            </span>
          </span>
          <span className="my-3 block">
            <span className="block font-grotesk text-5xl leading-none font-bold tracking-tight tabular-nums">
              {ready ? (
                m.value
              ) : (
                <>
                  <span aria-hidden className="inline-block h-[0.8em] w-[1.2ch] bg-black/15" />
                  <span className="sr-only">Đang tải…</span>
                </>
              )}
            </span>
            <span className="mt-1 block text-xs font-medium">{m.caption}</span>
          </span>
          <span className="nb-label flex min-h-6 items-center justify-between gap-2 border-t-2 border-edge pt-2 text-[11px]">
            {ready && (
              <>
                <span>{m.footer[0]}</span>
                {m.footer[1] && <span>{m.footer[1]}</span>}
              </>
            )}
          </span>
        </Link>
      ))}
    </section>
  )
}

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="border border-edge bg-card px-1.5 py-0.5 text-coral-ink">{children}</span>
}
