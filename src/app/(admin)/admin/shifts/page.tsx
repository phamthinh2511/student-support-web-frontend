import type { Metadata } from "next"
import { Suspense } from "react"
import { ShiftsView } from "@/components/admin/shifts/shifts-view"

export const metadata: Metadata = { title: "Lịch trực" }

export default function ShiftsPage() {
  // Tuần đang xem đọc từ URL (?week=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <ShiftsView />
    </Suspense>
  )
}
