import type { Metadata } from "next"
import { AppointmentsView } from "@/components/workspace/appointments/appointments-view"

export const metadata: Metadata = { title: "Lịch hẹn" }

export default function AppointmentsPage() {
  return <AppointmentsView />
}
