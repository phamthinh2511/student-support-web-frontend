"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import {
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Settings,
  Siren,
  Users,
  type LucideIcon,
} from "lucide-react"
import { authApi } from "@/lib/api-auth"
import { cn } from "@/lib/utils"
import { resetSessionStores, selectCounselorId, useAuthStore, useQueueCounters } from "@/stores"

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
    <aside className="flex border-b border-line bg-surface-low md:sticky md:top-16 md:h-[calc(100dvh-4rem)] md:w-64 md:shrink-0 md:flex-col md:justify-between md:overflow-y-auto md:border-r md:border-b-0">
      <nav aria-label="Điều hướng chính" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-2 md:flex-none md:overflow-visible md:p-4">
        {/* usePathname chỉ có lúc chạy: prerender dùng danh sách chưa đánh dấu mục hiện tại. */}
        <Suspense fallback={<NavList items={MAIN_NAV} pathname={null} />}>
          <ActiveNavList items={MAIN_NAV} />
        </Suspense>
      </nav>
      <div className="flex shrink-0 items-center border-l border-line p-2 md:block md:space-y-1 md:border-t md:border-l-0 md:p-4">
        <nav aria-label="Hệ thống">
          <Suspense fallback={<NavList items={FOOTER_NAV} pathname={null} />}>
            <ActiveNavList items={FOOTER_NAV} />
          </Suspense>
        </nav>
        <LogoutButton />
      </div>
    </aside>
  )
}

function ActiveNavList({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />
}

const itemClass = "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors md:px-4"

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
                itemClass,
                active ? "bg-card font-semibold text-primary shadow-card" : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">{label}</span>
              {count > 0 && (
                <span className="rounded-full bg-sos px-2 text-[11px] leading-5 font-semibold text-white tabular-nums">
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

function LogoutButton() {
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await authApi.logout()
        } catch {
          // bỏ qua lỗi nếu không gọi được mạng
        }
        resetSessionStores()
        if (typeof window !== "undefined") {
          window.location.href = "/login"
        }
      }}
      className={cn(itemClass, "w-full text-muted-foreground hover:bg-card/70 hover:text-foreground")}
    >
      <LogOut aria-hidden className="size-5 shrink-0" />
      <span className="hidden md:inline">Đăng xuất</span>
      <span className="sr-only md:hidden">Đăng xuất</span>
    </button>
  )
}
