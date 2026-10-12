"use client"

import { useMemo } from "react"
import { mockAppointments } from "@/mocks"
import { useWorkspaceReady } from "../workspace-providers"

const isSameLocalDay = (iso: string, ref: Date) => new Date(iso).toDateString() === ref.toDateString()

/**
 * Lịch hẹn hôm nay của tôi (kể cả buổi thay). Chỉ tính sau khi workspace
 * sẵn sàng để server và trình duyệt không lệch ngày giờ.
 * Khi có API: useQuery(['appointments', appointmentQuery]).
 */
export function useTodayAppointments() {
  const ready = useWorkspaceReady()
  return useMemo(() => (ready ? mockAppointments.filter((a) => isSameLocalDay(a.startTime, new Date())) : []), [ready])
}
