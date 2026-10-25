import type { Metadata } from "next"
import { Suspense } from "react"
import { NewAlertView } from "@/components/workspace/alerts/new-alert-view"

export const metadata: Metadata = { title: "Khởi tạo cảnh báo khẩn" }

export default function NewAlertPage() {
  // Sinh viên / sự kiện đọc từ URL (?student=&request=&profile=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <NewAlertView />
    </Suspense>
  )
}
