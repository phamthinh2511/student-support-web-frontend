import type { Metadata } from "next"
import { Suspense } from "react"
import { AppointmentsView } from "@/components/workspace/appointments/appointments-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Lịch hẹn" }

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-36 rounded-xl" />}>
      <AppointmentsView />
    </Suspense>
  )
}
