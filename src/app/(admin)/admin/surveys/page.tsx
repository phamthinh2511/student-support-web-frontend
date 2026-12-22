import type { Metadata } from "next"
import { Suspense } from "react"
import { AdminSurveysView } from "@/components/admin/surveys/admin-surveys-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Bộ khảo sát" }

export default function AdminSurveysPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-24 rounded-xl" />}>
      <AdminSurveysView />
    </Suspense>
  )
}
