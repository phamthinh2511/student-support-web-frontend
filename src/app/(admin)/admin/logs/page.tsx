import type { Metadata } from "next"
import { Suspense } from "react"
import { LogsView } from "@/components/admin/logs/logs-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Nhật ký hệ thống" }

export default function LogsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-24 rounded-xl" />}>
      <LogsView />
    </Suspense>
  )
}
