"use client"

import Link from "next/link"
import { Bell, Search, TriangleAlert } from "lucide-react"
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
import type { ShiftRole } from "@/types"

const ROLE_LABEL: Record<ShiftRole, string> = {
  PRIMARY: "Trực chính",
  BACKUP: "Trực dự phòng",
  OFF_DUTY: "Ngoài ca",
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
    <header className="sticky top-0 z-30 border-b-[3px] border-edge bg-canvas shadow-[0_3px_0_0_var(--edge)]">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <span className="nb-border nb-shadow-sm grid size-10 place-items-center bg-canary font-grotesk text-lg font-bold">
              HT
            </span>
            <span className="hidden sm:block">
              <span className="block font-grotesk text-lg leading-tight font-bold tracking-wider uppercase">Hỗ trợ sinh viên</span>
              <span className="nb-label block text-[10px] tracking-widest text-muted-foreground">Cổng chuyên viên</span>
            </span>
          </Link>

          {/* Tra cứu dùng chung bộ lọc `q` của hàng đợi: mã sự kiện, MSSV, họ tên. */}
          <form action="/tickets" role="search" className="relative hidden items-center lg:flex">
            <label htmlFor="quick-search" className="sr-only">
              Tra cứu nhanh
            </label>
            <Search aria-hidden className="pointer-events-none absolute left-3 size-4" strokeWidth={2.5} />
            <input
              id="quick-search"
              name="q"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Mã sự kiện, MSSV, họ tên…"
              className="nb-border-sm nb-shadow w-80 bg-card py-1.5 pr-3 pl-10 text-sm placeholder:text-muted-foreground focus:shadow-[4px_4px_0_0_var(--canary)]"
            />
          </form>
        </div>

        <div className="flex items-center gap-3">
          {shift && (
            <p className="nb-border-sm nb-shadow-sm hidden items-center gap-2 bg-card px-2.5 py-1.5 md:flex">
              <span aria-hidden className={cn("size-2.5 border-2 border-edge", onDuty ? "bg-mint" : "bg-muted")} />
              <span className="nb-label text-xs">{ROLE_LABEL[shift.myRole]}</span>
              {shift.shift && (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  đến {timeFmt.format(new Date(shift.shift.endTime))}
                </span>
              )}
            </p>
          )}

          <Link
            href="/#notifications"
            aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
            className="nb-border-sm nb-shadow-sm nb-press relative grid size-10 place-items-center bg-card hover:bg-muted"
          >
            <Bell aria-hidden className="size-5" strokeWidth={2.25} />
            {unread > 0 && (
              <span
                aria-hidden
                className="absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-items-center border border-edge bg-coral px-0.5 font-mono text-[10px] font-bold tabular-nums"
              >
                {unread}
              </span>
            )}
          </Link>

          {user && (
            <div className="flex items-center gap-2 border-l-[2.5px] border-edge pl-3">
              <span
                aria-hidden
                className="nb-border-sm nb-shadow-sm grid size-10 place-items-center bg-lavender font-grotesk text-sm font-bold"
              >
                {initials(user.displayName)}
              </span>
              <div className="hidden xl:block">
                <div className="max-w-44 truncate font-grotesk text-xs leading-none font-bold uppercase" translate="no">
                  {user.displayName}
                </div>
                <div className="nb-label mt-0.5 text-[10px] text-muted-foreground">Chuyên viên tư vấn</div>
              </div>
              <span className="sr-only xl:hidden">{user.displayName}</span>
            </div>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {handoverDue && (
          <p
            role="status"
            className="flex items-center gap-2 border-t-[3px] border-edge bg-canary px-4 py-2 text-sm font-semibold md:px-6"
          >
            <TriangleAlert aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
            Ca trực sắp kết thúc. Bàn giao các sự kiện còn mở trước khi rời ca.
          </p>
        )}
      </div>
    </header>
  )
}
