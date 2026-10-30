import type { Metadata } from "next"
import { Suspense } from "react"
import { SessionView } from "@/components/workspace/appointments/session-view"

export const metadata: Metadata = { title: "Ghi phiên tham vấn" }

export default function SessionPage() {
  // Mã lịch hẹn đọc bằng useParams phía client nên cần ranh giới Suspense.
  return (
    <Suspense>
      <SessionView />
    </Suspense>
  )
}
