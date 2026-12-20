"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { CalendarClock, ChartColumn, ClipboardList, HeartHandshake, LogOut, ScrollText, SlidersHorizontal, UserCircle, UsersRound, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSlidingHover } from "@/components/common/sliding-hover"
import { StarryBgToggle } from "@/components/common/starry-bg-toggle"
import { UserAvatar } from "@/components/common/user-avatar"
import { signOut } from "@/lib/api/auth"
import { selectUser, useAuthStore } from "@/stores"

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/admin/accounts", label: "Tài khoản", icon: UsersRound },
  { href: "/admin/shifts", label: "Lịch trực", icon: CalendarClock },
  { href: "/admin/surveys", label: "Bộ khảo sát", icon: ClipboardList },
  { href: "/admin/reports", label: "Báo cáo thống kê", icon: ChartColumn },
  { href: "/admin/settings", label: "Cấu hình vận hành", icon: SlidersHorizontal },
  { href: "/admin/logs", label: "Nhật ký & lỗi gửi", icon: ScrollText },
  { href: "/admin/account", label: "Tài khoản của tôi", icon: UserCircle },
]

export function AdminHeader() {
  const user = useAuthStore(selectUser)
  return (
    <header className="sticky top-0 z-30 border-b border-white/30 bg-card/90 shadow-sm backdrop-blur-xl print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <Link href="/admin/accounts" className="flex min-w-0 items-center gap-2.5 rounded-md">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
            <HeartHandshake aria-hidden className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] leading-5 font-semibold text-primary">Hỗ trợ tâm lý</span>
            <span className="block truncate text-xs text-muted-foreground">Quản trị hệ thống</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2.5">
          <StarryBgToggle showLabel />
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
    <aside className="ui-glass-sidebar flex border-b border-white/25 bg-surface-low/88 backdrop-blur-xl print:hidden md:sticky md:top-16 md:h-[calc(100svh-4rem)] md:w-60 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-b-0">
      <nav aria-label="Điều hướng quản trị" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-2 md:flex-none md:overflow-visible md:p-4">
        {/* usePathname chỉ có lúc chạy: prerender dùng danh sách chưa đánh dấu mục hiện tại. */}
        <Suspense fallback={<NavList pathname={null} />}>
          <ActiveNavList />
        </Suspense>
      </nav>
      <div className="shrink-0 border-l border-line p-2 md:border-t md:border-l-0 md:p-4">
        <LogoutButton />
      </div>
    </aside>
  )
}

function ActiveNavList() {
  return <NavList pathname={usePathname()} />
}

const itemClass = "relative z-10 flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-[var(--ease-out)] md:px-4"

function NavList({ pathname }: { pathname: string | null }) {
  const { containerRef, indicatorRef, onPointerOver, onPointerLeave, onPointerCancel } = useSlidingHover<HTMLUListElement>({
    selector: "a",
    mode: "pill",
  })

  return (
    <ul
      ref={containerRef}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      className="relative flex gap-1 md:flex-col"
    >
      <span ref={indicatorRef} aria-hidden className="ui-hover-pill" />
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname?.startsWith(href) ?? false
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
              {label}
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
      onClick={() => {
        void signOut()
      }}
      className={cn(itemClass, "w-full text-muted-foreground hover:bg-card/70 hover:text-foreground")}
    >
      <LogOut aria-hidden className="size-5 shrink-0" />
      <span className="hidden md:inline">Đăng xuất</span>
      <span className="sr-only md:hidden">Đăng xuất</span>
    </button>
  )
}
