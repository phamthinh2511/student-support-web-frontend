import type { Metadata } from "next"
import { Suspense } from "react"
import { AdminReportsView } from "@/components/workspace/reports/reports-view"

export const metadata: Metadata = { title: "Báo cáo thống kê" }

export default function AdminReportsPage() {
  return (
    <Suspense>
      <AdminReportsView />
    </Suspense>
  )
}
