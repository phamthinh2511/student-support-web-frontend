"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"
import { ConfirmDialog } from "@/components/common/ui"
import {
  CalendarClock,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FolderHeart,
  Inbox,
  LayoutDashboard,
  LogOut,
  Siren,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useSlidingHover } from "@/components/common/sliding-hover"
import { signOut } from "@/lib/api/auth"
import { USE_BACKEND } from "@/lib/api/http"
import { COUNSELOR_REQUESTS_QUERY_KEY, supportRequestsApi } from "@/lib/api/support-requests"
import { selectCounselorId, useAuthStore, useQueueCounters } from "@/stores"
import { useCounselorReady } from "./workspace-providers"

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  badge?: "urgent" | "requests"
  /** Đường dẫn khác cũng tính là mục này (vd màn con mở từ mục). */
  also?: string[]
}

const MAIN_NAV: NavItem[] = [
  { href: "/", label: "Bàn làm việc", icon: LayoutDashboard },
  { href: "/tickets", label: "Tiếp nhận SOS", icon: Siren, badge: "urgent" },
  { href: "/requests", label: "Yêu cầu hỗ trợ", icon: Inbox, badge: "requests" },
  { href: "/schedule", label: "Lịch làm việc", icon: CalendarClock },
  { href: "/appointments", label: "Lịch hẹn", icon: CalendarDays },
  { href: "/profiles", label: "Hồ sơ được giao", icon: FolderHeart, also: ["/alerts"] },
  { href: "/surveys", label: "Khảo sát tâm lý", icon: ClipboardList },
  { href: "/reports", label: "Báo cáo", icon: ChartColumn },
]

export function Sidebar() {
  return (
    <aside className="flex border-b border-line bg-surface-low print:hidden md:sticky md:top-16 md:h-[calc(100svh-4rem)] md:w-64 md:shrink-0 md:flex-col md:justify-between md:overflow-hidden md:border-r md:border-b-0">
      <nav aria-label="Điều hướng chính" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-2 md:overflow-x-visible md:overflow-y-auto md:p-4">
        {/* usePathname chỉ có lúc chạy: prerender dùng danh sách chưa đánh dấu mục hiện tại. */}
        <Suspense fallback={<NavList items={MAIN_NAV} pathname={null} />}>
          <ActiveNavList items={MAIN_NAV} />
        </Suspense>
      </nav>
      <div className="shrink-0 border-l border-line p-2 md:border-t md:border-l-0 md:p-4">
        <LogoutButton />
      </div>
    </aside>
  )
}

function ActiveNavList({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />
}

const itemClass = "relative z-10 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-[var(--ease-out)] md:px-4"

function NavList({ items, pathname }: { items: NavItem[]; pathname: string | null }) {
  const { containerRef, indicatorRef, onPointerOver, onPointerLeave, onPointerCancel } = useSlidingHover<HTMLUListElement>({
    selector: "a",
    mode: "pill",
  })
  const counselorId = useAuthStore(selectCounselorId)
  const counters = useQueueCounters(counselorId)
  const ready = useCounselorReady()
  const liveRequests = useQuery({
    enabled: USE_BACKEND && ready,
    queryKey: COUNSELOR_REQUESTS_QUERY_KEY,
    queryFn: () => supportRequestsApi.list(),
    staleTime: 15_000,
  })
  const requestsBadgeCount = USE_BACKEND
    ? (liveRequests.data ?? []).filter((r) => r.status === "PENDING" && r.assignedTo === null).length
    : counters.normalPending
  const badgeCount = { urgent: counters.sosPending + counters.overdue, requests: requestsBadgeCount }

  return (
    <ul
      ref={containerRef}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      className="relative flex gap-1 md:flex-col"
    >
      <span ref={indicatorRef} aria-hidden className="ui-hover-pill" />
      {items.map(({ href, label, icon: Icon, badge, also = [] }) => {
        const active =
          pathname !== null && (href === "/" ? pathname === "/" : [href, ...also].some((p) => pathname.startsWith(p)))
        const count = badge ? badgeCount[badge] : 0
        return (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                itemClass,
                active ? "bg-card font-semibold text-primary shadow-card" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">{label}</span>
              {count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 text-xs leading-5 font-semibold tabular-nums",
                    badge === "urgent" ? "bg-sos text-white" : "bg-secondary-soft text-secondary-ink",
                  )}
                >
                  {count}
                  <span className="sr-only">{badge === "urgent" ? " SOS cần xử lý" : " yêu cầu chờ tiếp nhận"}</span>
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
  const [confirmOpen, setConfirmOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className={cn(itemClass, "w-full text-muted-foreground hover:bg-card/70 hover:text-foreground")}
      >
        <LogOut aria-hidden className="size-5 shrink-0" />
        <span className="hidden md:inline">Đăng xuất</span>
        <span className="sr-only md:hidden">Đăng xuất</span>
      </button>
      <ConfirmDialog
        open={confirmOpen}
        title="Đăng xuất?"
        description="Nếu bạn đang trực SOS, hãy chắc chắn đã bàn giao hoặc báo chuyên viên dự phòng trước khi rời ca."
        confirmLabel="Đăng xuất"
        onConfirm={() => {
          setConfirmOpen(false)
          void signOut()
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  )
}
