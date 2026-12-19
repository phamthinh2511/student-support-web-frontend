// Định dạng ngày giờ cố định theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, GMT+7).

export const VN_TIME_ZONE = "Asia/Ho_Chi_Minh"
const VN_OFFSET_MS = 7 * 60 * 60 * 1000
const DAY_MS = 86_400_000

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const LOCAL_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * Chuyển chuỗi ngày giờ từ API thành Date chính xác theo múi giờ Việt Nam (GMT+7).
 * Backend Spring Boot trả LocalDateTime không kèm hậu tố múi giờ (giờ VN); nếu chuỗi
 * đã có Z hoặc ±HH:MM thì giữ nguyên đúng thời điểm tuyệt đối.
 */
export function parseApiDate(iso: string): Date {
  const s = iso.trim()
  if (DATE_ONLY_RE.test(s)) return new Date(`${s}T00:00:00+07:00`)
  if (LOCAL_DATETIME_RE.test(s)) return new Date(`${s.replace(" ", "T")}+07:00`)
  return new Date(s)
}

/** Mốc epoch ms của chuỗi ngày giờ từ API (giờ VN nếu thiếu hậu tố múi giờ). */
export const parseApiTime = (iso: string) => parseApiDate(iso).getTime()

/** Thành phần ngày/giờ theo đồng hồ Việt Nam (không phụ thuộc múi giờ máy/trình duyệt). */
export function vnParts(d: Date) {
  // Việt Nam cố định UTC+7, không có DST nên cộng offset + đọc UTC getters luôn chính xác.
  const vn = new Date(d.getTime() + VN_OFFSET_MS)
  return {
    year: vn.getUTCFullYear(),
    month: vn.getUTCMonth() + 1,
    day: vn.getUTCDate(),
    weekday: vn.getUTCDay(),
    hour: vn.getUTCHours(),
    minute: vn.getUTCMinutes(),
  }
}

export const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: VN_TIME_ZONE })
export const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: VN_TIME_ZONE })
export const shortDateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: VN_TIME_ZONE })
export const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", timeZone: VN_TIME_ZONE })
export const fullDateTimeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", timeZone: VN_TIME_ZONE })

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]

const pad2 = (n: number) => String(n).padStart(2, "0")

/** "T3 13/10" */
export const dayLabel = (d: Date) => {
  const p = vnParts(d)
  return `${WEEKDAY[p.weekday]} ${pad2(p.day)}/${pad2(p.month)}`
}

/** "T3 13/10 · 14:30" */
export const slotLabel = (iso: string) => {
  const d = parseApiDate(iso)
  return `${dayLabel(d)} · ${timeFmt.format(d)}`
}

/** "HH:mm" theo giờ Việt Nam (dùng cho <input type="time">). */
export const hhmm = (iso: string) => {
  const p = vnParts(parseApiDate(iso))
  return `${pad2(p.hour)}:${pad2(p.minute)}`
}

/** "YYYY-MM-DD" theo giờ Việt Nam (dùng cho <input type="date">). */
export const toISODate = (d: Date) => {
  const p = vnParts(d)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

/** "YYYY-MM-DD" -> Date 00:00 cùng ngày, giờ Việt Nam. */
export const fromISODate = (s: string) => new Date(`${s}T00:00:00+07:00`)

/** "YYYY-MM-DD" + "HH:mm" giờ Việt Nam -> ISO UTC. */
export const localISO = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString()

/** "YYYY-MM-DD" + "HH:mm" giờ Việt Nam giữ nguyên (không có hậu tố Z) cho Spring Boot LocalDateTime. */
export const toLocalDateTime = (date: string, time: string) => `${date}T${time}:00`

export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS)

/** Thứ Hai của tuần chứa ngày d (00:00 giờ Việt Nam). */
export const mondayOf = (d: Date) => addDays(fromISODate(toISODate(d)), -((vnParts(d).weekday + 6) % 7))

/** Mốc epoch ms của ô giờ `hour` thuộc ngày `day` theo giờ Việt Nam. */
export const vnCellStartMs = (day: Date, hour: number) => parseApiTime(`${toISODate(day)}T${pad2(hour)}:00:00`)

/** mm:ss, luôn dương. */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`
}
