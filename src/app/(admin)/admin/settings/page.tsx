import type { Metadata } from "next"
import { ConfigView } from "@/components/admin/settings/config-view"

export const metadata: Metadata = { title: "Cấu hình vận hành" }

export default function SettingsPage() {
  return <ConfigView />
}
