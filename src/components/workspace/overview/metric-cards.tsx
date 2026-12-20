"use client"

import Link from "next/link"
import { CalendarDays, PhoneCall, Siren, UserRoundCheck, type LucideIcon } from "lucide-react"
import { parseApiDate, parseApiTime, timeFmt } from "@/lib/format"
import { cn } from "@/lib/utils"
import { selectCounselorId, useAuthStore, useQueueCounters, useSlaClockStore } from "@/stores"
import { useWorkspaceReady } from "../workspace-providers"
import { useRecontactAppointmentsCount, useTodayAppointments } from "./use-today-appointments"

type Metric = {
  key: string
  label: string
  value: number
  caption: string
  footer: string
  href: string
  icon: LucideIcon
  /** Màu vòng biểu tượng. */
  tone: string
  /** Thẻ cần chú ý: viền đỏ và vầng sáng SOS. */
  alert?: boolean
}

export function MetricCards() {
  const ready = useWorkspaceReady()
  const c = useQueueCounters(useAuthStore(selectCounselorId))
  const cfg = useSlaClockStore((s) => s.config)
  const today = useTodayAppointments()

  // Selector trả về chính phần tử trong mảng nên chỉ re-render khi "ca kế tiếp" đổi, không phải mỗi giây.
  const next = useSlaClockStore((s) =>
    today.find((a) => parseApiTime(a.startTime) > s.now && (a.status === "CONFIRMED" || a.status === "PENDING")),
  )
  const needsNote = today.filter((a) => a.needsSessionNote).length
  const noShow = useRecontactAppointmentsCount()
  const sos = c.sosPending + c.overdue

  const metrics: Metric[] = [
    {
      key: "sos",
      label: "SOS cần tiếp nhận",
      value: sos,
      caption: `Chuyển dự phòng sau ${cfg.backupEscalationMinutes} phút, quá hạn sau ${cfg.overdueMinutes} phút`,
      footer: c.overdue > 0 ? `${c.overdue} sự kiện đã quá hạn` : "Chưa có sự kiện quá hạn",
      href: "/tickets?tab=sos",
      icon: Siren,
      tone: "bg-sos-soft text-sos",
      alert: sos > 0,
    },
    {
      key: "today",
      label: "Lịch hẹn hôm nay",
      value: today.length,
      caption: "Gồm cả buổi bạn thay",
      footer: [
        next ? `Ca kế tiếp: ${timeFmt.format(parseApiDate(next.startTime))}` : "Không còn ca sắp tới",
        needsNote > 0 ? `${needsNote} chưa ghi phiên` : null,
      ]
        .filter(Boolean)
        .join(", "),
      href: "/appointments",
      icon: CalendarDays,
      tone: "bg-secondary-soft text-secondary-ink",
    },
    {
      key: "mine",
      label: "Đang phụ trách",
      value: c.mineActive,
      caption: "Sự kiện bạn đã nhận, chưa kết thúc",
      footer: `${c.normalPending} yêu cầu thường đang chờ`,
      href: "/tickets?tab=mine",
      icon: UserRoundCheck,
      tone: "bg-primary-soft text-primary",
    },
    {
      key: "recontact",
      label: "Cần liên hệ lại",
      value: c.needRecontact + noShow,
      caption: "Người nhận chưa phản hồi hoặc sinh viên vắng hẹn",
      footer: `${c.needRecontact} sự kiện, ${noShow} vắng hẹn`,
      href: "/tickets?tab=recontact",
      icon: PhoneCall,
      tone: "bg-surface-container text-secondary-ink",
    },
  ]

  return (
    <section aria-label="Chỉ số trong ngày" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((m) => (
        <Link
          key={m.key}
          href={m.href}
          className={cn(
            "ui-glass-surface flex min-w-0 flex-col justify-between gap-3 rounded-xl border bg-card/94 p-5 shadow-[0_12px_32px_rgb(2_20_24/0.26)] backdrop-blur-md transition-[transform,box-shadow] duration-150 ease-[var(--ease-out)] hover:shadow-raised active:scale-[0.99] motion-reduce:active:scale-100",
            m.alert ? "border-sos/60 shadow-sos hover:shadow-sos" : "border-white/40",
          )}
        >
          <span className="flex items-start justify-between gap-3">
            <span className="text-[13px] leading-[18px] font-medium text-muted-foreground">{m.label}</span>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", m.tone)}>
              <m.icon aria-hidden className="size-5" />
            </span>
          </span>
          <span className="block">
            <span className={cn("block text-[40px] leading-[52px] font-bold tracking-[-0.02em] tabular-nums", m.alert && "text-sos")}>
              {ready ? (
                m.value
              ) : (
                <>
                  <span aria-hidden className="inline-block h-9 w-12 rounded-md bg-surface-low align-middle" />
                  <span className="sr-only">Đang tải…</span>
                </>
              )}
            </span>
            <span className="block text-xs leading-[18px] text-muted-foreground">{m.caption}</span>
          </span>
          <span className="min-h-[18px] border-t border-line pt-3 text-xs leading-[18px] font-medium">{ready && m.footer}</span>
        </Link>
      ))}
    </section>
  )
}
