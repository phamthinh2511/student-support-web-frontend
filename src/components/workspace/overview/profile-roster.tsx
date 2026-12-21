"use client"

import Link from "next/link"
import { Eye } from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { dateFmt, fromISODate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import { COUNSELOR_PROFILES_QUERY_KEY, supportProfilesApi, type CounselorProfileListItemDto } from "@/lib/api/support-profiles"
import type { ProfileStatus } from "@/types"
import { buttonClass, Notice } from "@/components/common/ui"
import { Chip, EmptyState, Panel, SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

const LIMIT = 6

const STATUS: Record<ProfileStatus, { label: string; tone: string }> = {
  IN_PROGRESS: { label: "Đang hỗ trợ", tone: "bg-primary-soft text-accent-foreground" },
  CLOSED: { label: "Đã kết thúc", tone: "bg-surface-container text-muted-foreground" },
}

export function ProfileRoster() {
  const ready = useCounselorReady()
  // Cùng query với trang Hồ sơ được giao (tab "Tất cả", không lọc) nên dùng chung cache.
  const list = useQuery({
    enabled: ready,
    queryKey: [...COUNSELOR_PROFILES_QUERY_KEY, undefined, ""],
    queryFn: () => supportProfilesApi.list(),
  })
  // Hồ sơ đang mở lên trước, hạn theo dõi gần nhất lên đầu.
  const rows = useMemo(
    () =>
      [...(list.data ?? [])].sort(
        (a, b) =>
          Number(a.status === "CLOSED") - Number(b.status === "CLOSED") ||
          (a.nextFollowUpDate ?? "9999").localeCompare(b.nextFollowUpDate ?? "9999"),
      ),
    [list.data],
  )

  return (
    <Panel
      id="profiles"
      title="Hồ sơ hỗ trợ đang theo dõi"
      description="Hồ sơ bạn phụ trách, sắp theo hạn theo dõi tiếp"
      action={{ href: "/profiles", label: "Xem tất cả" }}
    >
      {list.isPending ? (
        <SkeletonRows rows={4} className="h-11" />
      ) : list.isError ? (
        <div className="space-y-2.5">
          <Notice tone="error">Không tải được danh sách hồ sơ.</Notice>
          <button type="button" onClick={() => void list.refetch()} className={buttonClass.rowQuiet}>
            Thử lại
          </button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title="Bạn chưa phụ trách hồ sơ nào." />
      ) : (
        <>
          <div className="relative overflow-x-auto overscroll-x-contain rounded-lg border border-line">
            <SlidingTableHover>
            <table className="w-full min-w-[660px] border-collapse text-left text-[13px] leading-[18px]">
              <thead>
                <tr className="border-b border-line bg-surface-low text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Mã SV</th>
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Họ và tên</th>
                  <th scope="col" className="hidden px-2.5 py-2.5 font-semibold whitespace-nowrap 2xl:table-cell">Khoa</th>
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Tóm tắt</th>
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap text-center">Cần liên hệ lại</th>
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Theo dõi tiếp</th>
                  <th scope="col" className="px-2.5 py-2.5 font-semibold whitespace-nowrap">Trạng thái</th>
                  <th scope="col" className="px-2 py-2.5 text-center">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.slice(0, LIMIT).map((p) => (
                  <RosterRow key={p.profileId} profile={p} />
                ))}
              </tbody>
            </table>
            </SlidingTableHover>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Hiển thị {Math.min(LIMIT, rows.length)} trên {rows.length} hồ sơ
          </p>
        </>
      )}
    </Panel>
  )
}

function RosterRow({ profile: p }: { profile: CounselorProfileListItemDto }) {
  const status = STATUS[p.status]
  const today = toISODate(new Date())
  const followUp = p.nextFollowUpDate ? fromISODate(p.nextFollowUpDate) : null
  const followUpLate = p.status !== "CLOSED" && p.nextFollowUpDate !== null && p.nextFollowUpDate < today

  return (
    <tr>
      <td className="px-2.5 py-3 font-medium text-muted-foreground tabular-nums" translate="no">
        {p.studentCode}
      </td>
      <td className="max-w-36 truncate px-2.5 py-3 font-semibold">
        <Link href={`/profiles?id=${p.profileId}`} className="hover:text-primary hover:underline">
          {p.fullName}
        </Link>
      </td>
      <td className="hidden max-w-40 truncate px-2.5 py-3 text-muted-foreground 2xl:table-cell">{p.faculty ?? "Chưa cập nhật"}</td>
      <td className="min-w-36 max-w-56 px-2.5 py-3">
        <span className="line-clamp-2">{p.summary ?? "Chưa có tóm tắt"}</span>
      </td>
      <td className="px-2.5 py-3 text-center whitespace-nowrap">{p.needsRecontact ? <Chip className="bg-secondary-soft text-secondary-ink">Cần gọi lại</Chip> : "—"}</td>
      <td className="px-2.5 py-3 whitespace-nowrap">
        {followUp ? (
          <span className={cn("tabular-nums", followUpLate && "font-semibold text-sos-ink")}>
            {dateFmt.format(followUp)}
            {followUpLate && <span className="ml-1">(đã quá hạn)</span>}
          </span>
        ) : (
          <span className="text-muted-foreground">Chưa đặt</span>
        )}
      </td>
      <td className="px-2.5 py-3 whitespace-nowrap">
        <Chip className={status.tone}>{status.label}</Chip>
      </td>
      <td className="px-2 py-2 text-center">
        <Link
          href={`/profiles?id=${p.profileId}`}
          aria-label={`Xem hồ sơ ${p.fullName}`}
          className="inline-grid size-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-primary-soft hover:text-primary"
        >
          <Eye aria-hidden className="size-[18px]" />
        </Link>
      </td>
    </tr>
  )
}
