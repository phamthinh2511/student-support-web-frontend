"use client"

import { Tabs } from "@base-ui/react/tabs"
import { useCallback, useEffect } from "react"
import { cn } from "@/lib/utils"
import { clock, parseApiDate, timeFmt } from "@/lib/format"
import { REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { selectCounselorId, useAckSla, useAuthStore, useSortedQueue } from "@/stores"
import type { RequestListItem } from "@/types"
import { Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "../panel"
import { listCardClass, RequestStatusChip } from "../status"
import { useWorkspaceReady } from "../workspace-providers"
import { SosDetail } from "./sos-detail"

type Tab = "active" | "recontact" | "mine" | "closed"

const TABS: { key: Tab; label: string }[] = [
  { key: "active", label: "Đang mở" },
  { key: "recontact", label: "Cần liên hệ lại" },
  { key: "mine", label: "Tôi phụ trách" },
  { key: "closed", label: "Đã kết thúc" },
]

// Tham chiếu ổn định để useSortedQueue không tính lại vô ích.
const isEmergency = (i: RequestListItem) => i.source !== "NORMAL"
const FILTERS: Record<Exclude<Tab, "mine">, (i: RequestListItem) => boolean> = {
  active: (i) => isEmergency(i) && i.status !== "CLOSED",
  recontact: (i) => i.status === "NEED_RECONTACT",
  closed: (i) => isEmergency(i) && i.status === "CLOSED",
}

/** ?tab=sos (từ bàn làm việc) là tên cũ của "Đang mở". */
const toTab = (raw: string | null): Tab => (raw === "recontact" || raw === "mine" || raw === "closed" ? raw : "active")

export function SosView() {
  const ready = useWorkspaceReady()
  const me = useAuthStore(selectCounselorId)
  const { params, set } = useSearchParamState()
  const tab = toTab(params.get("tab"))

  const mine = useCallback((i: RequestListItem) => isEmergency(i) && i.status !== "CLOSED" && i.assignedTo?.counselorId === me, [me])
  const myActiveItems = useSortedQueue(mine)
  const items = useSortedQueue(tab === "mine" ? mine : FILTERS[tab])
  // Đã kết thúc: mới nhất lên đầu thay vì theo mốc SLA.
  const list = tab === "closed" ? [...items].reverse() : items

  const idParam = Number(params.get("id"))
  const selectedId = idParam > 0 ? idParam : (list[0]?.requestId ?? null)
  // Chốt sự kiện mặc định vào URL: sau khi tiếp nhận / ghi cuộc gọi hàng đợi sắp lại,
  // nếu chỉ dựa vào list[0] thì khung chi tiết sẽ nhảy sang sự kiện khác.
  useEffect(() => {
    if (!(idParam > 0) && selectedId !== null) set({ id: String(selectedId) })
  }, [idParam, selectedId, set])

  return (
    <>
      <PageHeader
        title="Tiếp nhận SOS"
        actions={
          <p className="rounded-full border border-white/15 bg-[#041d22]/55 px-3 py-1 text-xs text-teal-100/90 italic backdrop-blur-md">
            Thông báo đã gửi thành công không đồng nghĩa đã có người tiếp nhận.
          </p>
        }
      />

      {ready && myActiveItems.length >= 2 && (
        <div className="mb-4">
          <Notice tone="info">
            Bạn đang phụ trách {myActiveItems.length} sự kiện SOS cùng lúc — cân nhắc bàn giao ca nếu vượt tải.
          </Notice>
        </div>
      )}

      <Tabs.Root
        value={tab}
        onValueChange={(next) => {
          const key = String(next)
          set({ tab: key === "active" ? null : key, id: null })
        }}
        className="mb-4"
      >
        <Tabs.List
          aria-label="Lọc sự kiện"
          className="relative isolate flex gap-1 overflow-x-auto overscroll-x-contain rounded-lg border border-white/35 bg-surface-low/92 p-1 shadow-card backdrop-blur-md"
        >
          <Tabs.Indicator
            renderBeforeHydration
            className="ui-tabs-indicator pointer-events-none z-0 rounded-md bg-card shadow-card"
          />
          {TABS.map((t) => (
            <Tabs.Tab
              key={t.key}
              value={t.key}
              className="relative z-10 min-h-9 shrink-0 rounded-md px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
            >
              {t.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.Root>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-label="Danh sách sự kiện" className="flex flex-col gap-3 lg:col-span-4">
          {!ready ? (
            <SkeletonRows rows={3} className="h-24 rounded-xl" />
          ) : list.length === 0 ? (
            <EmptyState title={tab === "active" ? "Không có sự kiện khẩn cấp đang mở." : "Không có sự kiện nào trong mục này."} />
          ) : (
            list.map((item) => (
              <SosCard key={item.requestId} item={item} selected={item.requestId === selectedId} onSelect={() => set({ id: String(item.requestId) })} />
            ))
          )}
        </section>

        <div className="min-w-0 lg:col-span-8">
          {selectedId ? (
            <SosDetail key={selectedId} id={selectedId} />
          ) : (
            ready && <EmptyState title="Chọn một sự kiện để xem chi tiết." />
          )}
        </div>
      </div>
    </>
  )
}

function SosCard({ item, selected, onSelect }: { item: RequestListItem; selected: boolean; onSelect: () => void }) {
  const sla = useAckSla(item)

  let line: React.ReactNode
  switch (sla.phase) {
    case "ON_TIME":
      line = <span className="text-primary">Đang đếm <span className="tabular-nums">{clock(sla.elapsedMs)}</span></span>
      break
    case "BACKUP_ESCALATED":
      line = (
        <span className="text-sos-ink">
          Đã chuyển dự phòng · quá hạn sau <span className="tabular-nums">{clock(sla.msToOverdue ?? 0)}</span>
        </span>
      )
      break
    case "OVERDUE":
      line = <span className="text-sos-ink">Quá hạn{item.escalatedToSupervisorAt ? " · đã báo đầu mối trường" : ""}</span>
      break
    case "OUT_OF_HOURS":
      line = <span className="text-muted-foreground">Ngoài giờ · chờ ca sau tiếp nhận</span>
      break
    default:
      line = item.isFalseSOS ? (
        <span className="text-muted-foreground">Bấm nhầm</span>
      ) : item.status === "NEED_RECONTACT" ? (
        <span className="text-secondary-ink">Cần liên hệ lại</span>
      ) : item.source === "STUDENT_SOS" && !item.hasStudentCallLog && item.status !== "CLOSED" ? (
        <span className="text-amber-800">Chưa gọi sinh viên</span>
      ) : (
        <span className="text-muted-foreground">Phụ trách: {item.assignedTo?.fullName ?? "chưa có"}</span>
      )
  }

  const overdue = sla.phase === "OVERDUE" || sla.phase === "BACKUP_ESCALATED"
  const canHelp = item.alertSummary.canHelp ?? 0
  const cannotHelp = item.alertSummary.cannotHelp ?? 0
  const showTriage =
    (item.hasMisclickNote && !item.isFalseSOS) ||
    item.alertSummary.failed > 0 ||
    canHelp > 0 ||
    (cannotHelp > 0 && canHelp === 0)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(listCardClass(selected), !selected && overdue && "border-sos/50")}
    >
      <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <span className="text-sm font-semibold whitespace-nowrap tabular-nums" translate="no">
          {item.requestCode}
        </span>
        <RequestStatusChip status={item.status} />
      </span>
      <span className="mt-1 block text-[13px] text-foreground">
        {REQUEST_SOURCE_LABEL[item.source]} · <span translate="no">{item.student.fullName}</span>
      </span>
      {showTriage && (
        <span className="mt-1.5 flex flex-wrap gap-1">
          {item.hasMisclickNote && !item.isFalseSOS && (
            <Chip className="bg-amber-100 text-amber-900">SV báo bấm nhầm</Chip>
          )}
          {item.alertSummary.failed > 0 && (
            <Chip className="bg-sos-soft text-sos-ink">Cảnh báo lỗi ({item.alertSummary.failed})</Chip>
          )}
          {canHelp > 0 && (
            <Chip className="bg-emerald-50 text-emerald-800">Có người thân hỗ trợ</Chip>
          )}
          {cannotHelp > 0 && canHelp === 0 && (
            <Chip className="bg-amber-50 text-amber-900">Người thân chưa hỗ trợ được</Chip>
          )}
        </span>
      )}
      <span className="mt-1.5 flex items-start justify-between gap-2 text-xs font-medium">
        <span className="min-w-0">{line}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">{timeFmt.format(parseApiDate(item.createdAt))}</span>
      </span>
    </button>
  )
}
