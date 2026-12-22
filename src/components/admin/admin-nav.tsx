"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense, useEffect, useRef, useState } from "react"
import {
  CalendarClock,
  ChartColumn,
  ClipboardList,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  ScrollText,
  SlidersHorizontal,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useSlidingHover } from "@/components/common/sliding-hover"
import { ConfirmDialog } from "@/components/common/ui"
import { UserAvatar } from "@/components/common/user-avatar"
import { signOut } from "@/lib/api/auth"
import { selectUser, useAuthStore } from "@/stores"

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
}

const NAV_GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Vận hành",
    items: [
      { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
      { href: "/admin/accounts", label: "Tài khoản người dùng", icon: UsersRound },
      { href: "/admin/shifts", label: "Lịch trực", icon: CalendarClock },
      { href: "/admin/surveys", label: "Bộ khảo sát", icon: ClipboardList },
    ],
  },
  {
    heading: "Giám sát & Hệ thống",
    items: [
      { href: "/admin/reports", label: "Báo cáo thống kê", icon: ChartColumn },
      { href: "/admin/settings", label: "Cấu hình vận hành", icon: SlidersHorizontal },
      { href: "/admin/logs", label: "Nhật ký hệ thống", icon: ScrollText },
    ],
  },
]

function isNavActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false
  if (href === "/admin") return pathname === "/admin"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AdminHeader() {
  const user = useAuthStore(selectUser)
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur-md print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <Link href="/admin" className="flex min-w-0 items-center gap-2.5 rounded-md">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
            <HeartHandshake aria-hidden className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] leading-5 font-semibold text-primary">Hỗ trợ tâm lý</span>
            <span className="block truncate text-xs text-muted-foreground">Quản trị hệ thống</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2.5">
          {user && (
            <Link
              href="/admin/account"
              aria-label={`Tài khoản của tôi: ${user.displayName}`}
              className="flex min-w-0 items-center gap-2.5 rounded-md transition-colors hover:text-primary"
            >
              <UserAvatar src={user.avatarUrl} name={user.displayName} size="md" />
              <div className="hidden min-w-0 sm:block">
                <div className="truncate text-sm leading-tight font-semibold text-foreground" translate="no">
                  {user.displayName}
                </div>
                <div className="text-xs text-muted-foreground">Quản trị viên</div>
              </div>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}

export function AdminSidebar() {
  return (
    <aside className="flex border-b border-line bg-surface-low print:hidden md:sticky md:top-16 md:h-[calc(100svh-4rem)] md:w-64 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0">
      <div className="relative min-w-0 flex-1 md:flex-none md:overflow-y-auto">
        <nav
          aria-label="Điều hướng quản trị"
          className="overflow-x-auto overscroll-x-contain p-2 md:overflow-visible md:p-4"
        >
          {/* usePathname chỉ có lúc chạy: prerender dùng danh sách chưa đánh dấu mục hiện tại. */}
          <Suspense fallback={<NavList pathname={null} />}>
            <ActiveNavList />
          </Suspense>
        </nav>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface-low to-transparent md:hidden"
        />
      </div>
      <div className="shrink-0 border-l border-line p-2 pl-3 md:border-t md:border-l-0 md:p-4">
        <LogoutButton />
      </div>
    </aside>
  )
}

function ActiveNavList() {
  return <NavList pathname={usePathname()} />
}

const itemClass =
  "relative z-10 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-[var(--ease-out)] md:px-4"

function NavList({ pathname }: { pathname: string | null }) {
  const { containerRef, indicatorRef, onPointerOver, onPointerLeave, onPointerCancel } = useSlidingHover<HTMLDivElement>({
    selector: "a",
    mode: "pill",
  })
  const activeRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      activeRef.current?.scrollIntoView({ inline: "nearest", block: "nearest" })
    }
  }, [pathname])

  return (
    <div
      ref={containerRef}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      className="relative flex gap-1 md:flex-col md:gap-5"
    >
      <span ref={indicatorRef} aria-hidden className="ui-hover-pill" />
      {NAV_GROUPS.map((group) => (
        <div key={group.heading} className="flex shrink-0 gap-1 md:flex-col md:gap-1">
          <p className="hidden px-4 pb-1 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase md:block">
            {group.heading}
          </p>
          <ul className="flex gap-1 md:flex-col">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isNavActive(pathname, href)
              return (
                <li key={href} className="shrink-0">
                  <Link
                    ref={active ? activeRef : undefined}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      itemClass,
                      active ? "bg-card font-semibold text-primary shadow-card" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden className="size-5 shrink-0" />
                    {label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function LogoutButton() {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className={cn(itemClass, "w-full justify-center text-muted-foreground hover:bg-card/70 hover:text-foreground md:justify-start")}
      >
        <LogOut aria-hidden className="size-5 shrink-0" />
        <span className="hidden md:inline">Đăng xuất</span>
        <span className="sr-only md:hidden">Đăng xuất</span>
      </button>
      <ConfirmDialog
        open={confirmOpen}
        tone="softDanger"
        title="Đăng xuất khỏi cổng quản trị?"
        description="Phiên đăng nhập hiện tại sẽ kết thúc và bạn cần đăng nhập lại để tiếp tục quản trị hệ thống."
        confirmLabel="Đăng xuất"
        pending={pending}
        onConfirm={() => {
          setPending(true)
          void signOut()
        }}
        onClose={() => {
          if (!pending) setConfirmOpen(false)
        }}
      />
    </>
  )
}
