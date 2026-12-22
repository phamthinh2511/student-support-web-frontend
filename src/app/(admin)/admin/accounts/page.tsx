import type { Metadata } from "next"
import { Suspense } from "react"
import { AccountsView } from "@/components/admin/accounts/accounts-view"
import { SkeletonRows } from "@/components/workspace/panel"

export const metadata: Metadata = { title: "Tài khoản người dùng" }

export default function AccountsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} className="h-24 rounded-xl" />}>
      <AccountsView />
    </Suspense>
  )
}
