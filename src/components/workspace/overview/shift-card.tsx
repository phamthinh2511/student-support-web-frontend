"use client"

import { ShieldCheck } from "lucide-react"
import { useDutyShiftStore } from "@/stores"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

const timeFmt = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" })

export function ShiftCard() {
  const ready = useWorkspaceReady()
  const view = useDutyShiftStore((s) => s.current)

  return (
    <Panel id="shift" title="Ca trực hiện tại" icon={ShieldCheck}>
      {!ready ? (
        <SkeletonRows rows={1} className="h-24" />
      ) : !view?.shift ? (
        <EmptyState
          title={
            view?.isWithinServiceHours
              ? "Đang trong giờ phục vụ · Chưa có ca trực cố định, hàng đợi SOS mở cho mọi chuyên viên đang hoạt động."
              : "Đang ngoài giờ phục vụ. SOS mới vẫn được ghi nhận, không cam kết phản hồi tức thời."
          }
        />
      ) : (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 text-sm">
          <dt className="text-[13px] text-muted-foreground">Thời gian</dt>
          <dd className="font-semibold tabular-nums">
            {timeFmt.format(new Date(view.shift.startTime))} đến {timeFmt.format(new Date(view.shift.endTime))}
          </dd>
          <dt className="text-[13px] text-muted-foreground">Trực chính</dt>
          <dd className="flex min-w-0 items-center gap-2 font-semibold">
            <span className="truncate">{view.primary?.fullName ?? "Chưa phân công"}</span>
            {view.myRole === "PRIMARY" && <Chip className="bg-primary-soft text-accent-foreground">Bạn</Chip>}
          </dd>
          <dt className="text-[13px] text-muted-foreground">Dự phòng</dt>
          <dd className="flex min-w-0 items-center gap-2 font-semibold">
            <span className="truncate">{view.backup?.fullName ?? "Chưa phân công"}</span>
            {view.myRole === "BACKUP" && <Chip className="bg-primary-soft text-accent-foreground">Bạn</Chip>}
          </dd>
        </dl>
      )}
    </Panel>
  )
}
