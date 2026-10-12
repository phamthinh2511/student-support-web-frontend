import type { Metadata } from "next"
import { MetricCards } from "@/components/workspace/overview/metric-cards"
import { NotificationsFeed } from "@/components/workspace/overview/notifications-feed"
import { OverviewHero } from "@/components/workspace/overview/overview-hero"
import { PriorityQueue } from "@/components/workspace/overview/priority-queue"
import { ProfileRoster } from "@/components/workspace/overview/profile-roster"
import { RecontactPanel } from "@/components/workspace/overview/recontact-panel"
import { ShiftCard } from "@/components/workspace/overview/shift-card"
import { TodayAppointments } from "@/components/workspace/overview/today-appointments"

export const metadata: Metadata = { title: "Bàn làm việc" }

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <OverviewHero />
      <MetricCards />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <PriorityQueue />
          <ProfileRoster />
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-4">
          <TodayAppointments />
          <ShiftCard />
          <RecontactPanel />
          <NotificationsFeed />
        </div>
      </div>
    </div>
  )
}
