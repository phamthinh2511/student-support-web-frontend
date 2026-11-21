import type { Metadata } from "next"
import { Suspense } from "react"
import { AdminSurveysView } from "@/components/admin/surveys/admin-surveys-view"

export const metadata: Metadata = { title: "Bộ khảo sát" }

export default function AdminSurveysPage() {
  return (
    <Suspense>
      <AdminSurveysView />
    </Suspense>
  )
}
