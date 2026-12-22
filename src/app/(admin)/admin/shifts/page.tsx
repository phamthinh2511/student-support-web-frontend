import type { Metadata } from "next"
import { Suspense } from "react"
import { ShiftsView } from "@/components/admin/shifts/shifts-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Lịch trực" }

export default function ShiftsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-24 rounded-xl" />}>
      <ShiftsView />
    </Suspense>
  )
}
