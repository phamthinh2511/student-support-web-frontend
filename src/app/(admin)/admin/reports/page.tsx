import type { Metadata } from "next"
import { Suspense } from "react"
import { AdminReportsView } from "@/components/workspace/reports/reports-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Báo cáo thống kê" }

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-24 rounded-xl" />}>
      <AdminReportsView />
    </Suspense>
  )
}
