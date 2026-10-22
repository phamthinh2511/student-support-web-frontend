import type { Metadata } from "next"
import { Suspense } from "react"
import { AccountsView } from "@/components/admin/accounts/accounts-view"

export const metadata: Metadata = { title: "Tài khoản" }

export default function AccountsPage() {
  // Bộ lọc đọc từ URL (useSearchParams) nên cần ranh giới Suspense.
  return (
    <Suspense>
      <AccountsView />
    </Suspense>
  )
}
