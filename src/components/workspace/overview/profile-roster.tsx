"use client"

import Link from "next/link"
import { Eye } from "lucide-react"
import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { mockProfiles } from "@/mocks"
import type { ProfileListItem, ProfileStatus } from "@/types"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useWorkspaceReady } from "../workspace-providers"

const LIMIT = 6

const STATUS: Record<ProfileStatus, { label: string; tone: string }> = {
  IN_PROGRESS: { label: "Đang hỗ trợ", tone: "bg-cyan" },
  CLOSED: { label: "Đã kết thúc", tone: "bg-lime" },
}

const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })

/** "YYYY-MM-DD" theo giờ địa phương -> Date 00:00 cùng ngày. */
const localDate = (d: string) => {
  const [y, m, day] = d.split("-").map(Number)
  return new Date(y, m - 1, day)
}

export function ProfileRoster() {
  const ready = useWorkspaceReady()
  // Khi có API: useQuery(['profiles']). Hồ sơ đang mở lên trước, hạn theo dõi gần nhất lên đầu.
  const rows = useMemo(
    () =>
      ready
        ? [...mockProfiles].sort(
            (a, b) =>
              Number(a.status === "CLOSED") - Number(b.status === "CLOSED") ||
              (a.nextFollowUpDate ?? "9999").localeCompare(b.nextFollowUpDate ?? "9999"),
          )
        : [],
    [ready],
  )

  return (
    <Panel
      id="profiles"
      title="Hồ sơ hỗ trợ đang theo dõi"
      description="Hồ sơ bạn phụ trách, sắp theo hạn theo dõi tiếp"
      action={{ href: "/students", label: "Xem tất cả" }}
    >
      {!ready ? (
        <SkeletonRows rows={4} className="h-10" />
      ) : rows.length === 0 ? (
        <EmptyState title="Bạn chưa phụ trách hồ sơ nào." />
      ) : (
        <>
          <div className="relative overflow-x-auto overscroll-x-contain border-[2.5px] border-edge">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="nb-label border-b-2 border-edge bg-sand text-[11px] tracking-wider">
                  <th scope="col" className="border-r-2 border-edge p-2">Mã SV</th>
                  <th scope="col" className="border-r-2 border-edge p-2">Họ và tên</th>
                  <th scope="col" className="border-r-2 border-edge p-2">Khoa</th>
                  <th scope="col" className="border-r-2 border-edge p-2">Tóm tắt</th>
                  <th scope="col" className="border-r-2 border-edge p-2 text-center">Sự kiện mở</th>
                  <th scope="col" className="border-r-2 border-edge p-2">Theo dõi tiếp</th>
                  <th scope="col" className="border-r-2 border-edge p-2">Trạng thái</th>
                  <th scope="col" className="p-2 text-center">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-edge">
                {rows.slice(0, LIMIT).map((p) => (
                  <RosterRow key={p.profileId} profile={p} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="nb-label mt-3 text-[11px] text-muted-foreground">
            Hiển thị {Math.min(LIMIT, rows.length)} trên {rows.length} hồ sơ
          </p>
        </>
      )}
    </Panel>
  )
}

function RosterRow({ profile: p }: { profile: ProfileListItem }) {
  const status = STATUS[p.status]
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const followUp = p.nextFollowUpDate ? localDate(p.nextFollowUpDate) : null
  const followUpLate = p.status !== "CLOSED" && followUp !== null && followUp < today

  return (
    <tr className="hover:bg-cyan/25">
      <td className="border-r-2 border-edge bg-sand/60 p-2 font-mono font-bold" translate="no">
        {p.student.studentCode}
      </td>
      <td className="max-w-40 truncate border-r-2 border-edge p-2 font-bold">{p.student.fullName}</td>
      <td className="max-w-40 truncate border-r-2 border-edge p-2 text-muted-foreground">{p.student.faculty ?? "Chưa cập nhật"}</td>
      <td className="max-w-64 border-r-2 border-edge p-2">
        <span className="line-clamp-2">{p.summary ?? "Chưa có tóm tắt"}</span>
      </td>
      <td className="border-r-2 border-edge p-2 text-center font-mono font-bold tabular-nums">{p.openRequestCount}</td>
      <td className="border-r-2 border-edge p-2 whitespace-nowrap">
        {followUp ? (
          <span className={cn("font-mono tabular-nums", followUpLate && "font-bold text-coral-ink")}>
            {dateFmt.format(followUp)}
            {followUpLate && <span className="ml-1 font-sans font-semibold">(đã quá hạn)</span>}
          </span>
        ) : (
          <span className="text-muted-foreground">Chưa đặt</span>
        )}
      </td>
      <td className="border-r-2 border-edge p-2">
        <Chip className={status.tone}>{status.label}</Chip>
      </td>
      <td className="p-2 text-center">
        <Link
          href={`/students/${p.student.studentId}`}
          aria-label={`Xem hồ sơ ${p.student.fullName}`}
          className="inline-grid size-7 place-items-center border border-edge bg-card shadow-[1px_1px_0_0_var(--edge)] hover:bg-canary"
        >
          <Eye aria-hidden className="size-4" strokeWidth={2.25} />
        </Link>
      </td>
    </tr>
  )
}
