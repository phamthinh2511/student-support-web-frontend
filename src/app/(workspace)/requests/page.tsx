import type { Metadata } from "next"
import { Suspense } from "react"
import { RequestsView } from "@/components/workspace/requests/requests-view"

export const metadata: Metadata = { title: "Yêu cầu hỗ trợ" }

export default function RequestsPage() {
  // Bộ lọc và yêu cầu đang chọn đọc từ URL nên cần ranh giới Suspense.
  return (
    <Suspense>
      <RequestsView />
    </Suspense>
  )
}
