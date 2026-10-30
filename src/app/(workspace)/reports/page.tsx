import type { Metadata } from "next"
import { ReportsView } from "@/components/workspace/reports/reports-view"

export const metadata: Metadata = { title: "Báo cáo" }

export default function ReportsPage() {
  return <ReportsView />
}
