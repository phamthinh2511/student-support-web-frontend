// Định dạng ngày giờ theo giờ địa phương, dùng chung cho các màn chuyên viên.

export const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })
export const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
export const shortDateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" })
export const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]

const pad2 = (n: number) => String(n).padStart(2, "0")

/** "T3 13/10" */
export const dayLabel = (d: Date) => `${WEEKDAY[d.getDay()]} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`

/** "T3 13/10 · 14:30" */
export const slotLabel = (iso: string) => `${dayLabel(new Date(iso))} · ${timeFmt.format(new Date(iso))}`

/** "HH:mm" theo giờ địa phương (dùng cho <input type="time">). */
export const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** "YYYY-MM-DD" theo giờ địa phương (dùng cho <input type="date">). */
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

/** "YYYY-MM-DD" -> Date 00:00 cùng ngày, giờ địa phương. */
export const fromISODate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** "YYYY-MM-DD" + "HH:mm" giờ địa phương -> ISO UTC. */
export const localISO = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString()

/** "YYYY-MM-DD" + "HH:mm" giờ địa phương giữ nguyên (không có hậu tố Z) cho Spring Boot LocalDateTime. */
export const toLocalDateTime = (date: string, time: string) => `${date}T${time}:00`

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** Thứ Hai của tuần chứa ngày d. */
export const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))

/** mm:ss, luôn dương. */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`
}
