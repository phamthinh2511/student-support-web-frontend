"use client"

import Link from "next/link"
import { Bell, CalendarClock, HeartHandshake, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  isHandoverDue,
  selectIsOnDuty,
  selectUnreadCount,
  selectUser,
  useAuthStore,
  useDutyShiftStore,
  useNotificationStore,
  useSlaClockStore,
} from "@/stores"
import type { ShiftRole, UserRole } from "@/types"

const SHIFT_LABEL: Record<ShiftRole, string> = {
  PRIMARY: "Trực chính",
  BACKUP: "Trực dự phòng",
  OFF_DUTY: "Ngoài ca",
}

const ROLE_LABEL: Partial<Record<UserRole, string>> = {
  COUNSELOR: "Chuyên viên tư vấn",
  ADMIN: "Quản trị viên",
}

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })

/** Chữ cái đầu của họ và tên cuối: "Nguyễn Thị Lan" -> "NL". */
function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

export function AppHeader() {
  const user = useAuthStore(selectUser)
  const shift = useDutyShiftStore((s) => s.current)
  const onDuty = useDutyShiftStore(selectIsOnDuty)
  const unread = useNotificationStore(selectUnreadCount)
  const handoverDue = useSlaClockStore((s) => isHandoverDue(shift, s.now))

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur-md print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-md">
            <span className="grid size-10 place-items-center rounded-full bg-primary-soft text-primary">
              <HeartHandshake aria-hidden className="size-5" />
            </span>
            <span className="hidden sm:block">
              <span className="block text-[15px] leading-5 font-semibold text-primary">Hỗ trợ sinh viên</span>
              <span className="block text-xs text-muted-foreground">Cổng chuyên viên</span>
            </span>
          </Link>

          {/* Tra cứu dùng chung bộ lọc `q` của hàng đợi: mã sự kiện, MSSV, họ tên. */}
          <form action="/tickets" role="search" className="relative hidden items-center lg:flex">
            <label htmlFor="quick-search" className="sr-only">
              Tra cứu nhanh
            </label>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 size-4 text-outline" />
            <input
              id="quick-search"
              name="q"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Mã sự kiện, MSSV, họ tên…"
              className="h-10 w-80 rounded-md border border-transparent bg-surface-low pr-3 pl-10 text-sm transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-outline focus:border-primary focus:bg-card focus:shadow-[0_0_0_3px_rgb(0_103_102/0.2)] focus:outline-none"
            />
          </form>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          {shift && (
            <p
              className={cn(
                "hidden items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium md:flex",
                onDuty ? "bg-primary-soft text-accent-foreground" : "bg-surface-low text-muted-foreground",
              )}
            >
              <CalendarClock aria-hidden className="size-4" />
              {SHIFT_LABEL[shift.myRole]}
              {shift.shift && (
                <span className="tabular-nums opacity-80">
                  {timeFmt.format(new Date(shift.shift.startTime))}–{timeFmt.format(new Date(shift.shift.endTime))}
                </span>
              )}
            </p>
          )}
          {shift?.shift && (
            <p className="hidden text-[13px] text-muted-foreground xl:block">
              {shift.myRole === "PRIMARY" ? "Dự phòng" : "Trực chính"}:{" "}
              <span className="font-semibold text-foreground" translate="no">
                {(shift.myRole === "PRIMARY" ? shift.backup : shift.primary)?.fullName ?? "Chưa phân công"}
              </span>
            </p>
          )}

          <Link
            href="/#notifications"
            aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
            className="relative grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
          >
            <Bell aria-hidden className="size-5" />
            {unread > 0 && (
              <span
                aria-hidden
                className="absolute top-1 right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sos px-1 text-[10px] font-semibold text-white tabular-nums"
              >
                {unread}
              </span>
            )}
          </Link>

          {user && (
            <div className="flex items-center gap-2.5 border-l border-line pl-3">
              <span aria-hidden className="grid size-10 place-items-center rounded-full bg-secondary-soft text-sm font-semibold text-secondary-ink">
                {initials(user.displayName)}
              </span>
              <div className="hidden xl:block">
                <div className="max-w-44 truncate text-sm leading-tight font-semibold" translate="no">
                  {user.displayName}
                </div>
                <div className="text-xs text-muted-foreground">{ROLE_LABEL[user.role] ?? user.role}</div>
              </div>
              <span className="sr-only xl:hidden">{user.displayName}</span>
            </div>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {handoverDue && (
          <p role="status" className="border-t border-line bg-secondary-soft px-4 py-2 text-sm font-medium text-secondary-ink md:px-6">
            Ca trực sắp kết thúc. Bàn giao các sự kiện còn mở trước khi rời ca.
          </p>
        )}
      </div>
    </header>
  )
}
