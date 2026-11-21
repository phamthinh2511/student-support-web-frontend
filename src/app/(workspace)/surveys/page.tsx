import type { Metadata } from "next"
import { Suspense } from "react"
import { WorkspaceSurveysView } from "@/components/workspace/surveys/workspace-surveys-view"

export const metadata: Metadata = { title: "Khảo sát tâm lý" }

export default function WorkspaceSurveysPage() {
  // Tab hiện tại đọc từ URL (?tab=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <WorkspaceSurveysView />
    </Suspense>
  )
}
