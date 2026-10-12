"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import {
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Siren,
  Users,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { selectCounselorId, useAuthStore, useQueueCounters } from "@/stores"

type NavItem = { href: string; label: string; icon: LucideIcon; badge?: "urgent" }

const MAIN_NAV: NavItem[] = [
  { href: "/", label: "Bàn làm việc", icon: LayoutDashboard },
  { href: "/tickets", label: "Hàng đợi SOS", icon: Siren, badge: "urgent" },
  { href: "/appointments", label: "Lịch hẹn", icon: CalendarDays },
  { href: "/students", label: "Sinh viên", icon: Users },
  { href: "/canned-responses", label: "Mẫu phản hồi", icon: MessageSquareText },
  { href: "/analytics", label: "Thống kê", icon: ChartColumn },
]

const FOOTER_NAV: NavItem[] = [{ href: "/settings", label: "Cài đặt", icon: Settings }]

export function Sidebar() {
  return (
    <aside className="flex border-b-[3px] border-edge bg-sand md:sticky md:top-16 md:h-[calc(100dvh-4rem)] md:w-64 md:shrink-0 md:flex-col md:justify-between md:overflow-y-auto md:border-r-[3px] md:border-b-0 md:shadow-[3px_0_0_0_var(--edge)]">
      <nav aria-label="Điều hướng chính" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-3 md:flex-none md:overflow-visible md:p-4">
        {/* usePathname chỉ có lúc chạy: prerender dùng danh sách chưa đánh dấu mục hiện tại. */}
        <Suspense fallback={<NavList items={MAIN_NAV} pathname={null} />}>
          <ActiveNavList items={MAIN_NAV} />
        </Suspense>
      </nav>
      <nav aria-label="Hệ thống" className="shrink-0 border-l-2 border-edge p-3 md:border-t-2 md:border-l-0 md:p-4">
        <Suspense fallback={<NavList items={FOOTER_NAV} pathname={null} />}>
          <ActiveNavList items={FOOTER_NAV} />
        </Suspense>
      </nav>
    </aside>
  )
}

function ActiveNavList({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />
}

function NavList({ items, pathname }: { items: NavItem[]; pathname: string | null }) {
  const counselorId = useAuthStore(selectCounselorId)
  const counters = useQueueCounters(counselorId)
  const urgent = counters.sosPending + counters.overdue

  return (
    <ul className="flex gap-1 md:flex-col">
      {items.map(({ href, label, icon: Icon, badge }) => {
        const active = pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href))
        const count = badge === "urgent" ? urgent : 0
        return (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "nb-label relative flex items-center gap-2 border-2 px-3 py-2 text-xs whitespace-nowrap md:px-4",
                active
                  ? "nb-shadow border-edge bg-canary"
                  : "border-transparent hover:border-edge hover:bg-muted hover:shadow-[3px_3px_0_0_var(--edge)]",
              )}
            >
              <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={2.25} />
              <span className="flex-1">{label}</span>
              {count > 0 && (
                <span className="border border-edge bg-coral px-1.5 font-mono text-[10px] font-bold tabular-nums">
                  {count}
                  <span className="sr-only"> SOS cần xử lý</span>
                </span>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
