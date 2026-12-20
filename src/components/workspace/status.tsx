import { APPOINTMENT_STATUS_LABEL, DELIVERY_STATUS_LABEL, PROFILE_STATUS_LABEL, REQUEST_STATUS_LABEL } from "@/lib/domain/labels"
import { cn } from "@/lib/utils"
import type { AppointmentStatus, DeliveryStatus, ProfileStatus, RequestStatus } from "@/types"
import { Chip } from "./panel"

// Màu trạng thái dùng chung cho các màn chuyên viên. Đỏ (sos) chỉ dành cho
// quá hạn / lỗi gửi; vàng cho việc đang chờ người khác xử lý.

const WAITING = "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
const ACTIVE = "bg-primary-soft text-accent-foreground"
const FOLLOW_UP = "bg-secondary-soft text-secondary-ink"
const ALERT = "bg-sos-soft text-sos-ink"
const DONE = "bg-surface-container text-muted-foreground"

const REQUEST_TONE: Record<RequestStatus, string> = {
  PENDING: WAITING,
  ACKNOWLEDGED: ACTIVE,
  IN_PROGRESS: ACTIVE,
  NEED_RECONTACT: FOLLOW_UP,
  OVERDUE: ALERT,
  CLOSED: DONE,
}

const APPOINTMENT_TONE: Record<AppointmentStatus, string> = {
  PENDING: WAITING,
  CONFIRMED: ACTIVE,
  RESCHEDULE_REQUESTED: FOLLOW_UP,
  CANCELLED: DONE,
  COMPLETED: DONE,
  NO_SHOW: ALERT,
  EXPIRED: DONE,
}

const DELIVERY_TONE: Record<DeliveryStatus, string> = {
  PENDING: WAITING,
  DELIVERED: ACTIVE,
  FAILED: ALERT,
  CANCELLED: DONE,
  BLOCKED: DONE,
}

const PROFILE_TONE: Record<ProfileStatus, string> = { IN_PROGRESS: ACTIVE, CLOSED: DONE }

export function RequestStatusChip({ status, className }: { status: RequestStatus; className?: string }) {
  return <Chip className={cn(REQUEST_TONE[status], className)}>{REQUEST_STATUS_LABEL[status]}</Chip>
}

export function AppointmentStatusChip({ status }: { status: AppointmentStatus }) {
  return <Chip className={APPOINTMENT_TONE[status]}>{APPOINTMENT_STATUS_LABEL[status]}</Chip>
}

export function DeliveryStatusText({ status }: { status: DeliveryStatus }) {
  return <Chip className={DELIVERY_TONE[status]}>{DELIVERY_STATUS_LABEL[status]}</Chip>
}

export function ProfileStatusChip({ status }: { status: ProfileStatus }) {
  return <Chip className={PROFILE_TONE[status]}>{PROFILE_STATUS_LABEL[status]}</Chip>
}

/** Tiêu đề nhỏ in hoa cho từng khối trong thẻ chi tiết. */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h3 className={cn("mb-2 text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase", className)}>{children}</h3>
}

/** Ô chọn trong danh sách bên trái (master-detail). */
export const listCardClass = (selected: boolean) =>
  cn(
    "ui-glass-surface block w-full rounded-xl border bg-card/94 p-4 text-left shadow-[0_8px_24px_rgb(2_20_24/0.22)] backdrop-blur-md transition-[transform,border-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:shadow-raised active:scale-[0.99] motion-reduce:active:scale-100",
    selected ? "border-primary ring-1 ring-primary ring-inset" : "border-white/40 hover:border-teal-200",
  )
