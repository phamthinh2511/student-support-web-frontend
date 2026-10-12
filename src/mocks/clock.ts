// Mọi timestamp trong mock được tính tương đối theo MOCK_NOW để các mốc
// SLA (3 phút / 8 phút) luôn đúng mỗi lần chạy dev.
// Đặt NEXT_PUBLIC_MOCK_NOW="2026-10-12T09:00:00+07:00" để cố định thời gian
// (cần khi render mock ở Server Component, tránh lệch hydration).

const fixed = process.env.NEXT_PUBLIC_MOCK_NOW
export const MOCK_NOW = fixed ? Date.parse(fixed) : Date.now()

const MINUTE = 60_000
const HOUR = 60 * MINUTE

export const iso = (ms: number) => new Date(ms).toISOString()
export const minutesAgo = (m: number) => iso(MOCK_NOW - m * MINUTE)
export const minutesFromNow = (m: number) => iso(MOCK_NOW + m * MINUTE)
export const hoursAgo = (h: number) => iso(MOCK_NOW - h * HOUR)

/** Mốc giờ tròn theo giờ địa phương: dayAt(-1, 9) = 09:00 hôm qua. */
export function dayAt(dayOffset: number, hour: number, minute = 0): string {
  const d = new Date(MOCK_NOW)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

/** Đầu giờ hiện tại + h giờ (dùng cho lịch "hôm nay, sắp tới"). */
export function todayPlusHours(h: number): string {
  const d = new Date(MOCK_NOW)
  d.setMinutes(0, 0, 0)
  return iso(d.getTime() + h * HOUR)
}

export const addMinutes = (isoStr: string, m: number) => iso(Date.parse(isoStr) + m * MINUTE)
/** "YYYY-MM-DD" theo giờ địa phương. */
export function dateOnly(isoStr: string): string {
  const d = new Date(isoStr)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
