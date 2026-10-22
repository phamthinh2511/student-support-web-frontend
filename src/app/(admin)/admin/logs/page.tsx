import type { Metadata } from "next"
import { Suspense } from "react"
import { LogsView } from "@/components/admin/logs/logs-view"

export const metadata: Metadata = { title: "Nhật ký và lỗi gửi" }

export default function LogsPage() {
  // Bộ lọc đọc từ URL (useSearchParams) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <LogsView />
    </Suspense>
  )
}
