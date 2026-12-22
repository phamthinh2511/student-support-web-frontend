import type { Metadata } from "next"
import { AdminOverviewView } from "@/components/admin/overview/admin-overview-view"

export const metadata: Metadata = { title: "Tổng quan quản trị" }

export default function AdminHomePage() {
  return <AdminOverviewView />
}
