import type { Metadata } from "next"
import { Suspense } from "react"
import { ProfilesView } from "@/components/workspace/profiles/profiles-view"

export const metadata: Metadata = { title: "Hồ sơ được giao" }

export default function ProfilesPage() {
  // Hồ sơ đang chọn đọc từ URL (?id=) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <ProfilesView />
    </Suspense>
  )
}
