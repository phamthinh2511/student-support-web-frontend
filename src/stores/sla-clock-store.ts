// SlaClockStore - MỘT đồng hồ dùng chung cho mọi bộ đếm ngược SLA.
// Thay vì mỗi dòng ticket tự setInterval, các component subscribe `now`
// (chỉ dòng SOS chưa tiếp nhận mới cần subscribe).

import { create } from "zustand"
import type { SystemConfig } from "@/types"

type SlaConfig = Pick<SystemConfig, "backupEscalationMinutes" | "overdueMinutes" | "contactResponseDeadlineMinutes">

interface SlaClockState {
  now: number
  config: SlaConfig
  /** Lấy từ /config khi khởi động (FR-44: đổi cấu hình không cần sửa code). */
  setConfig: (config: SlaConfig) => void
  start: () => () => void
}

let timer: ReturnType<typeof setInterval> | null = null
let subscribers = 0

export const useSlaClockStore = create<SlaClockState>()((set) => ({
  now: Date.now(),
  config: { backupEscalationMinutes: 3, overdueMinutes: 8, contactResponseDeadlineMinutes: 15 },
  setConfig: (config) => set({ config }),
  /** Gọi trong useEffect của layout workspace; trả về hàm dừng. */
  start: () => {
    subscribers += 1
    if (!timer) timer = setInterval(() => set({ now: Date.now() }), 1000)
    return () => {
      subscribers -= 1
      if (subscribers === 0 && timer) {
        clearInterval(timer)
        timer = null
      }
    }
  },
}))
