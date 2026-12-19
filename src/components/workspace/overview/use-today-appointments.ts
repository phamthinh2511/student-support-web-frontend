"use client"

import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { COUNSELOR_APPOINTMENTS_QUERY_KEY, counselorAppointmentsApi } from "@/lib/api/appointments"
import { parseApiDate, toISODate } from "@/lib/format"
import { useCounselorReady, useWorkspaceReady } from "../workspace-providers"

/**
 * Query dùng chung danh sách lịch hẹn cho khu vực Tổng quan (/).
 * Chỉ kích hoạt sau khi phiên COUNSELOR sẵn sàng để không rò rỉ call cho vai trò khác.
 */
export function useTodayAppointmentsQuery() {
  const workspaceReady = useWorkspaceReady()
  const counselorReady = useCounselorReady()
  return useQuery({
    enabled: workspaceReady && counselorReady,
    queryKey: COUNSELOR_APPOINTMENTS_QUERY_KEY,
    queryFn: () => counselorAppointmentsApi.list(),
  })
}

/**
 * Lịch hẹn hôm nay của tôi (kể cả buổi thay).
 */
export function useTodayAppointments() {
  const query = useTodayAppointmentsQuery()
  return useMemo(() => {
    const rows = query.data ?? []
    const today = toISODate(new Date())
    return rows
      .filter((a) => toISODate(parseApiDate(a.startTime)) === today)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }, [query.data])
}

/** Số sinh viên vắng mặt chưa liên hệ lại (NO_SHOW). */
export function useRecontactAppointmentsCount() {
  const query = useTodayAppointmentsQuery()
  return useMemo(
    () => (query.data ?? []).filter((a) => a.status === "NO_SHOW" && !a.recontacted).length,
    [query.data],
  )
}
