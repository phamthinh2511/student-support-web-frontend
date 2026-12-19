// DutyShiftStore - ca trực hiện tại & vai trò của tôi (US30, US33, US34).
// Header hiển thị "Đang trực chính / dự phòng / ngoài ca"; khi ca sắp kết thúc
// mà còn sự kiện mở, UI nhắc bàn giao.

import { create } from "zustand"
import { parseApiTime } from "@/lib/format"
import type { CurrentShiftView } from "@/types"

/** Nhắc bàn giao trước khi hết ca (phút). */
const HANDOVER_REMINDER_MINUTES = 15

interface DutyShiftState {
  current: CurrentShiftView | null
  setCurrent: (view: CurrentShiftView) => void
}

export const useDutyShiftStore = create<DutyShiftState>()((set) => ({
  current: null,
  setCurrent: (current) => set({ current }),
}))

export const selectIsOnDuty = (s: DutyShiftState) => s.current?.myRole === "PRIMARY" || s.current?.myRole === "BACKUP"

export function isHandoverDue(view: CurrentShiftView | null, now: number): boolean {
  if (!view?.shift || view.myRole === "OFF_DUTY") return false
  const msLeft = parseApiTime(view.shift.endTime) - now
  return msLeft > 0 && msLeft <= HANDOVER_REMINDER_MINUTES * 60_000
}
