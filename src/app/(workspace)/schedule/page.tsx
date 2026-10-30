import type { Metadata } from "next"
import { Suspense } from "react"
import { ScheduleView } from "@/components/workspace/schedule/schedule-view"

export const metadata: Metadata = { title: "Lịch làm việc" }

export default function SchedulePage() {
  // Tuần đang xem đọc từ URL (?week=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <ScheduleView />
    </Suspense>
  )
}
