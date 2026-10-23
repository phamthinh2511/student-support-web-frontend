import type { Metadata } from "next"
import { Suspense } from "react"
import { SosView } from "@/components/workspace/sos/sos-view"

export const metadata: Metadata = { title: "Tiếp nhận SOS" }

export default function TicketsPage() {
  // Tab và sự kiện đang chọn đọc từ URL (?tab=&id=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <SosView />
    </Suspense>
  )
}
