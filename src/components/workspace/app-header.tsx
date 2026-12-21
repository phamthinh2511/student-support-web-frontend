"use client"

import Link from "next/link"
import { Bell, BellRing, CalendarClock, HeartHandshake, Search, Volume2, VolumeX } from "lucide-react"
import { parseApiDate, VN_TIME_ZONE } from "@/lib/format"
import { cn } from "@/lib/utils"
import { UserAvatar } from "@/components/common/user-avatar"
import { USE_BACKEND } from "@/lib/api/http"
import { useSosAlertPrefs } from "@/lib/sos-alert-effects"
import {
  isHandoverDue,
  selectCounselorId,
  selectIsOnDuty,
  selectUnreadCount,
  selectUser,
  useAuthStore,
  useDutyShiftStore,
  useNotificationStore,
  useQueueCounters,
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

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: VN_TIME_ZONE })

export function AppHeader() {
  const user = useAuthStore(selectUser)
  const counselorId = useAuthStore(selectCounselorId)
  const shift = useDutyShiftStore((s) => s.current)
  const onDuty = useDutyShiftStore(selectIsOnDuty)
  const unreadMock = useNotificationStore(selectUnreadCount)
  const counters = useQueueCounters(counselorId)
  const unread = USE_BACKEND ? counters.sosPending + counters.overdue : unreadMock
  const soundEnabled = useSosAlertPrefs((s) => s.soundEnabled)
  const enableSound = useSosAlertPrefs((s) => s.enableSound)
  const disableSound = useSosAlertPrefs((s) => s.disableSound)
  const notifPerm = useSosAlertPrefs((s) => s.notificationPermission)
  const requestNotif = useSosAlertPrefs((s) => s.requestNotificationPermission)

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur-md print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-4 xl:gap-5">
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
            <Search aria-hidden className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
            <input
              id="quick-search"
              name="q"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Mã sự kiện, MSSV, họ tên…"
              className="h-10 w-52 rounded-md border border-transparent bg-surface-low pr-3 pl-10 text-sm transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:shadow-[0_0_0_3px_rgb(0_103_102/0.2)] focus:outline-none 2xl:w-80"
            />
          </form>
        </div>

        <div className="flex shrink-0 items-center gap-2 md:gap-2.5">
          {shift && (
            <p
              className={cn(
                "hidden shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap md:flex",
                onDuty ? "bg-primary-soft text-accent-foreground" : "bg-surface-low text-muted-foreground",
              )}
            >
              <CalendarClock aria-hidden className="size-4 shrink-0" />
              {SHIFT_LABEL[shift.myRole]}
              {shift.shift && (
                <span className="tabular-nums opacity-80">
                  {timeFmt.format(parseApiDate(shift.shift.startTime))}–{timeFmt.format(parseApiDate(shift.shift.endTime))}
                </span>
              )}
            </p>
          )}
          {shift?.shift && (
            <p className="hidden shrink-0 text-[13px] whitespace-nowrap text-muted-foreground xl:block">
              {shift.myRole === "PRIMARY" ? "Dự phòng" : "Trực chính"}:{" "}
              <span
                className="inline-block max-w-40 truncate align-bottom font-semibold text-foreground"
                title={(shift.myRole === "PRIMARY" ? shift.backup : shift.primary)?.fullName ?? "Chưa phân công"}
                translate="no"
              >
                {(shift.myRole === "PRIMARY" ? shift.backup : shift.primary)?.fullName ?? "Chưa phân công"}
              </span>
            </p>
          )}

          {USE_BACKEND && (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => (soundEnabled ? disableSound() : void enableSound())}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? "Đã bật âm thanh SOS" : "Bật âm thanh cảnh báo SOS"}
                title={soundEnabled ? "Đã bật âm thanh SOS" : "Bật âm thanh cảnh báo SOS"}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors xl:px-3",
                  soundEnabled
                    ? "border-primary/30 bg-primary-soft text-accent-foreground"
                    : "border-line bg-surface-low text-muted-foreground hover:text-foreground",
                )}
              >
                {soundEnabled ? <Volume2 aria-hidden className="size-4 shrink-0" /> : <VolumeX aria-hidden className="size-4 shrink-0" />}
                <span className="hidden xl:inline">{soundEnabled ? "Đã bật âm thanh SOS" : "Bật âm thanh"}</span>
              </button>
              {notifPerm === "default" && (
                <button
                  type="button"
                  onClick={() => void requestNotif()}
                  aria-label="Bật thông báo trình duyệt"
                  title="Bật thông báo trình duyệt"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-low px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground xl:px-3"
                >
                  <BellRing aria-hidden className="size-4 shrink-0" />
                  <span className="hidden xl:inline">Bật thông báo</span>
                </button>
              )}
            </div>
          )}

          <Link
            href={USE_BACKEND ? "/tickets" : "/#notifications"}
            aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
            className="relative grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
          >
            <Bell aria-hidden className="size-5" />
            {unread > 0 && (
              <span
                aria-hidden
                className="absolute top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-sos px-1 text-xs font-semibold text-white tabular-nums"
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </Link>

          {user && (
            <Link
              href="/account"
              aria-label={`Tài khoản của tôi: ${user.displayName}`}
              className="flex shrink-0 items-center gap-2.5 rounded-md border-l border-line pl-3 transition-colors hover:text-primary"
            >
              <UserAvatar src={user.avatarUrl} name={user.displayName} size="md" />
              <div className="hidden xl:block">
                <div className="max-w-44 truncate text-sm leading-tight font-semibold" translate="no">
                  {user.displayName}
                </div>
                <div className="text-xs text-muted-foreground">{ROLE_LABEL[user.role] ?? user.role}</div>
              </div>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}

export function ShiftHandoverBanner() {
  const shift = useDutyShiftStore((s) => s.current)
  const handoverDue = useSlaClockStore((s) => isHandoverDue(shift, s.now))

  return (
    <div aria-live="polite" className="print:hidden">
      {handoverDue && (
        <div className="border-b border-line bg-secondary-soft px-4 py-2 text-sm font-medium text-secondary-ink md:px-6">
          <p role="status" className="mx-auto max-w-7xl">
            Ca trực sắp kết thúc. Bàn giao các sự kiện còn mở trước khi rời ca.
          </p>
        </div>
      )}
    </div>
  )
}
