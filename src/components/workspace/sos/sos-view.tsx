"use client"

import { Tabs } from "@base-ui/react/tabs"
import { ArrowUp, Search, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { clock, parseApiDate, timeFmt } from "@/lib/format"
import { REQUEST_SOURCE_LABEL } from "@/lib/domain/labels"
import { selectCounselorId, useAckSla, useAuthStore, useSortedQueue } from "@/stores"
import type { RequestListItem } from "@/types"
import { controlClass, Notice, PageHeader, ResultCount, useSearchParamState } from "@/components/common/ui"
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
  const rawTab = params.get("tab")
  const explicitTab = rawTab ? toTab(rawTab) : null
  const q = params.get("q") ?? ""

  const [searchInput, setSearchInput] = useState(q)
  const [prevQ, setPrevQ] = useState(q)
  if (prevQ !== q) {
    setPrevQ(q)
    setSearchInput(q)
  }

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === q) return
    const timer = window.setTimeout(() => {
      set({ q: trimmed || null, id: null })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput, q, set])

  const mine = useCallback((i: RequestListItem) => isEmergency(i) && i.status !== "CLOSED" && i.assignedTo?.counselorId === me, [me])
  const activeItems = useSortedQueue(FILTERS.active)
  const recontactItems = useSortedQueue(FILTERS.recontact)
  const myActiveItems = useSortedQueue(mine)
  const closedItems = useSortedQueue(FILTERS.closed)

  const idParam = Number(params.get("id"))

  const tabForId: Tab | null = useMemo(() => {
    if (!(idParam > 0)) return null
    if (activeItems.some((i) => i.requestId === idParam)) return "active"
    if (recontactItems.some((i) => i.requestId === idParam)) return "recontact"
    if (closedItems.some((i) => i.requestId === idParam)) return "closed"
    return null
  }, [idParam, activeItems, recontactItems, closedItems])

  const tab: Tab = explicitTab ?? tabForId ?? "active"

  const rawList = useMemo(() => {
    if (tab === "mine") return myActiveItems
    if (tab === "recontact") return recontactItems
    if (tab === "closed") return [...closedItems].reverse()
    return activeItems
  }, [tab, activeItems, recontactItems, myActiveItems, closedItems])

  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return rawList
    return rawList.filter(
      (i) =>
        i.requestCode.toLowerCase().includes(term) ||
        i.student.fullName.toLowerCase().includes(term) ||
        i.student.studentCode.toLowerCase().includes(term),
    )
  }, [rawList, q])

  const counts: Record<Tab, number> = {
    active: activeItems.length,
    recontact: recontactItems.length,
    mine: myActiveItems.length,
    closed: closedItems.length,
  }

  const selectedId = idParam > 0 ? idParam : (list[0]?.requestId ?? null)
  const detailRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!(idParam > 0) && selectedId !== null) set({ id: String(selectedId) })
  }, [idParam, selectedId, set])

  function handleSelect(requestId: number) {
    set({ id: String(requestId) })
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
        const titleEl = document.getElementById("sos-detail-title")
        if (titleEl) {
          titleEl.setAttribute("tabindex", "-1")
          titleEl.focus({ preventScroll: true })
        }
      }, 60)
    }
  }

  return (
    <>
      <PageHeader title="Tiếp nhận SOS" />

      {ready && myActiveItems.length >= 2 && (
        <div className="mb-4">
          <Notice tone="info">
            Bạn đang phụ trách {myActiveItems.length} sự kiện SOS cùng lúc — cân nhắc bàn giao ca nếu vượt tải.
          </Notice>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs.Root
          value={tab}
          onValueChange={(next) => {
            const key = String(next)
            set({ tab: key === "active" ? null : key, id: null })
          }}
        >
          <Tabs.List
            aria-label="Lọc sự kiện"
            className="relative isolate flex gap-1 overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-surface-low p-1"
          >
            <Tabs.Indicator
              renderBeforeHydration
              className="ui-tabs-indicator pointer-events-none z-0 rounded-md bg-card shadow-card"
            />
            {TABS.map((t) => (
              <Tabs.Tab
                key={t.key}
                value={t.key}
                className="relative z-10 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
              >
                {t.label}
                <span
                  className={cn(
                    "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                    t.key === "active" && counts.active > 0
                      ? "bg-sos-soft text-sos-ink"
                      : "bg-slate-200/80 text-slate-600",
                  )}
                >
                  {counts[t.key]}
                </span>
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>

        <div className="relative w-full lg:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchInput}
            aria-label="Tìm sự kiện SOS theo mã, MSSV hoặc họ tên"
            placeholder="Tìm mã sự kiện, MSSV, họ tên…"
            onChange={(e) => setSearchInput(e.target.value)}
            className={cn(controlClass, "h-10 pr-9 pl-9 text-xs")}
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => {
                setSearchInput("")
                set({ q: null, id: null })
              }}
              className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground before:absolute before:-inset-1.5 hover:bg-surface-low hover:text-foreground"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {q && ready && (
        <div className="mb-3">
          <ResultCount count={list.length} noun={`sự kiện khớp "${q}"`} />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section ref={listRef} aria-label="Danh sách sự kiện" className="flex flex-col gap-3 lg:col-span-4">
          {!ready ? (
            <SkeletonRows rows={3} className="h-24 rounded-xl" />
          ) : list.length === 0 ? (
            <EmptyState title={q ? `Không tìm thấy sự kiện nào khớp "${q}".` : tab === "active" ? "Không có sự kiện khẩn cấp đang mở." : "Không có sự kiện nào trong mục này."} />
          ) : (
            list.map((item) => (
              <SosCard key={item.requestId} item={item} selected={item.requestId === selectedId} onSelect={() => handleSelect(item.requestId)} />
            ))
          )}
        </section>

        <div ref={detailRef} className="min-w-0 scroll-mt-20 lg:col-span-8">
          <button
            type="button"
            onClick={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-primary hover:bg-primary-soft/50 lg:hidden"
          >
            <ArrowUp aria-hidden className="size-3.5" />
            Danh sách SOS
          </button>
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
      line = (
        <span className="text-primary">
          Còn <span className="font-semibold tabular-nums">{clock(sla.msToBackup ?? 0)}</span> → dự phòng
        </span>
      )
      break
    case "BACKUP_ESCALATED":
      line = (
        <span className="text-sos-ink">
          Còn <span className="font-semibold tabular-nums">{clock(sla.msToOverdue ?? 0)}</span> → quá hạn
        </span>
      )
      break
    case "OVERDUE":
      line = (
        <span className="font-semibold text-sos-ink">
          Quá hạn · đã chờ <span className="tabular-nums">{clock(sla.elapsedMs)}</span>
          {item.escalatedToSupervisorAt ? " · đã báo đầu mối" : ""}
        </span>
      )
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
      className={cn(listCardClass(selected), overdue && !selected && "border-sos/40")}
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tabular-nums text-muted-foreground" translate="no">
          {item.requestCode}
        </span>
        <RequestStatusChip status={item.status} />
      </span>
      <span className="mt-1.5 block truncate text-sm font-semibold text-foreground" translate="no">
        {item.student.fullName}
      </span>
      <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
        {REQUEST_SOURCE_LABEL[item.source]} · {timeFmt.format(parseApiDate(item.createdAt))}
      </span>
      <span className="mt-1.5 block text-xs">{line}</span>
      {showTriage && (
        <span className="mt-2 flex flex-wrap gap-1.5">
          {item.hasMisclickNote && !item.isFalseSOS && (
            <Chip className="bg-amber-50 text-amber-800 ring-1 ring-amber-200">SV báo bấm nhầm</Chip>
          )}
          {item.alertSummary.failed > 0 && (
            <Chip className="bg-sos-soft text-sos-ink">{item.alertSummary.failed} cảnh báo gửi lỗi</Chip>
          )}
          {canHelp > 0 && <Chip className="bg-emerald-50 text-emerald-800">Có người thân hỗ trợ</Chip>}
          {cannotHelp > 0 && canHelp === 0 && (
            <Chip className="bg-surface-low text-muted-foreground">Người thân chưa hỗ trợ được</Chip>
          )}
        </span>
      )}
    </button>
  )
}
