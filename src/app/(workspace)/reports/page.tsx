import type { Metadata } from "next"
import { Suspense } from "react"
import { CounselorReportsView } from "@/components/workspace/reports/reports-view"

export const metadata: Metadata = { title: "Báo cáo" }

export default function ReportsPage() {
  return (
    <Suspense>
      <CounselorReportsView />
    </Suspense>
  )
}
