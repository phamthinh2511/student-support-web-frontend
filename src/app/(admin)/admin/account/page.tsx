import type { Metadata } from "next"
import { AdminAccountView } from "@/components/admin/account/admin-account-view"

export const metadata: Metadata = { title: "Tài khoản của tôi" }

export default function AdminAccountPage() {
  return <AdminAccountView />
}
