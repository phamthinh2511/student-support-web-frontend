"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { APPOINTMENT_STATUS_LABEL, REQUEST_SOURCE_LABEL, REQUEST_STATUS_LABEL, SEVERITY_LABEL } from "@/lib/domain/labels"
import { dateFmt, fromISODate, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { mockCounselorApi, type MyProfileDetail, type MyProfileListItem } from "@/mocks"
import type { ApiError, ID } from "@/types"
import { buttonClass, Notice, PageHeader, useSearchParamState } from "@/components/common/ui"
import { EmptyState, SkeletonRows } from "../panel"
import { listCardClass, ProfileStatusChip, SectionLabel } from "../status"
import { useCounselorReady } from "../workspace-providers"

const fmtDate = (iso: string | null) => (iso ? dateFmt.format(iso.length === 10 ? fromISODate(iso) : new Date(iso)) : null)

export function ProfilesView() {
  const ready = useCounselorReady()
  const { params, set } = useSearchParamState()
  const list = useQuery({ enabled: ready, queryKey: ["profiles"], queryFn: mockCounselorApi.listProfiles })
  const rows = list.data ?? []
  const idParam = Number(params.get("id"))
  const selectedId = idParam > 0 ? idParam : (rows[0]?.profileId ?? null)

  return (
    <>
      <PageHeader title="Hồ sơ được giao" />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-label="Danh sách hồ sơ" className="flex flex-col gap-3.5 lg:col-span-5">
          {!list.data ? (
            <SkeletonRows rows={3} className="h-24 rounded-xl" />
          ) : rows.length === 0 ? (
            <EmptyState title="Bạn chưa phụ trách hồ sơ nào." />
          ) : (
            rows.map((p) => <ProfileCard key={p.profileId} p={p} selected={p.profileId === selectedId} onSelect={() => set({ id: String(p.profileId) })} />)
          )}
        </section>
        <div className="min-w-0 lg:col-span-7">{selectedId && <ProfileDetailCard key={selectedId} id={selectedId} />}</div>
      </div>
    </>
  )
}

function ProfileCard({ p, selected, onSelect }: { p: MyProfileListItem; selected: boolean; onSelect: () => void }) {
  const followUpLate = p.nextFollowUpDate !== null && p.status !== "CLOSED" && p.nextFollowUpDate < toISODate(new Date())
  return (
    <button type="button" onClick={onSelect} aria-current={selected ? "true" : undefined} className={listCardClass(selected)}>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold" translate="no">
          {p.student.fullName}
        </span>
        {p.status === "CLOSED" && <ProfileStatusChip status="CLOSED" />}
      </span>
      <span className="mt-1 block text-xs text-muted-foreground">
        Hỗ trợ gần nhất: <span className="font-medium text-foreground">{fmtDate(p.lastSupportAt) ?? "Chưa có buổi"}</span>
      </span>
      <span className="block text-xs text-muted-foreground">
        Theo dõi tiếp:{" "}
        <span className={cn("font-medium", followUpLate ? "text-sos-ink" : "text-foreground")}>
          {fmtDate(p.nextFollowUpDate) ?? "Chưa đặt"}
          {followUpLate && " (đã quá hạn)"}
        </span>
      </span>
      {p.needsRecontact && <span className="mt-1 block text-xs font-medium text-amber-800">Vắng hẹn – cần liên hệ lại</span>}
    </button>
  )
}

type HistoryEntry = { key: string; at: string; content: React.ReactNode }

function buildHistory(p: MyProfileDetail): HistoryEntry[] {
  const entries: HistoryEntry[] = [{ key: "received", at: `${p.receivedDate}T00:00:00`, content: "Hồ sơ được tiếp nhận" }]
  for (const s of p.sessions) {
    entries.push({
      key: `s${s.sessionId}`,
      at: s.sessionTime,
      content: (
        <>
          Phiên tham vấn · {s.latest.editor.fullName} ·{" "}
          <Link href={`/appointments/${s.appointmentId}/session`} className="font-medium text-secondary hover:underline">
            xem
          </Link>
        </>
      ),
    })
  }
  for (const r of p.requests) {
    const href = r.source === "NORMAL" ? `/requests?id=${r.requestId}` : `/tickets?id=${r.requestId}`
    entries.push({
      key: `r${r.requestId}`,
      at: r.createdAt,
      content: (
        <>
          {REQUEST_SOURCE_LABEL[r.source]}{" "}
          <Link href={href} className="font-medium text-secondary hover:underline" translate="no">
            {r.requestCode}
          </Link>
          {r.severityLevel && ` · ${SEVERITY_LABEL[r.severityLevel]}`} · {REQUEST_STATUS_LABEL[r.status]}
        </>
      ),
    })
  }
  for (const a of p.appointments.filter((x) => x.status === "NO_SHOW" || x.status === "CANCELLED")) {
    entries.push({ key: `a${a.appointmentId}`, at: a.startTime, content: `Lịch hẹn · ${APPOINTMENT_STATUS_LABEL[a.status]}` })
  }
  for (const s of p.surveyResults) {
    entries.push({
      key: `q${s.resultId}`,
      at: s.createdAt,
      content: `Phiếu khảo sát v${s.surveyVersion} · ${s.status === "COMPLETE" ? "Hoàn tất" : "Chưa đủ dữ liệu"}`,
    })
  }
  for (const a of p.assignments) {
    entries.push({
      key: `t${a.assignmentId}`,
      at: a.assignedAt,
      content: a.from ? `Chuyển hồ sơ từ ${a.from.fullName} sang ${a.to.fullName}` : `Giao cho ${a.to.fullName}`,
    })
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at))
}

function ProfileDetailCard({ id }: { id: ID }) {
  const ready = useCounselorReady()
  const q = useQuery({ enabled: ready, queryKey: ["profile", id], queryFn: () => mockCounselorApi.getProfile(id) })

  if (q.isError) return <Notice tone="error">{(q.error as unknown as ApiError).message}</Notice>
  if (!q.data) return <SkeletonRows rows={3} className="h-32 rounded-xl" />

  const p = q.data
  const plan = p.latestPlan
  // Buổi cần ghi: đã diễn ra chưa ghi, hoặc buổi đã xác nhận từ hôm nay trở về trước.
  const today = toISODate(new Date())
  const toRecord =
    p.appointments.find((a) => a.needsSessionNote) ??
    p.appointments.find((a) => a.status === "CONFIRMED" && toISODate(new Date(a.startTime)) <= today)

  return (
    <section aria-labelledby="profile-title" className="rounded-xl border border-line bg-card p-6 shadow-card">
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <h2 id="profile-title" className="text-lg font-semibold" translate="no">
          {p.student.fullName}
        </h2>
        <ProfileStatusChip status={p.status} />
      </div>
      <p className="mb-5 text-xs text-muted-foreground">
        <span translate="no">{p.student.studentCode}</span> · {p.student.faculty ?? "Chưa cập nhật khoa"} · Tiếp nhận {fmtDate(p.receivedDate)} · Phụ
        trách: <span className="font-medium text-foreground">Bạn</span>
      </p>

      <div className="mb-5">
        <SectionLabel>Tóm tắt quá trình</SectionLabel>
        <p className="text-[13px]">{p.summary ?? "Chưa có tóm tắt."}</p>
      </div>

      <div className="mb-5">
        <SectionLabel>Kế hoạch theo dõi</SectionLabel>
        {plan ? (
          <>
            <p className="text-[13px]">
              {plan.plan ?? "Chưa ghi kế hoạch"} · Hẹn tiếp: <b className="font-medium">{fmtDate(plan.nextFollowUpDate) ?? "chưa đặt"}</b>
            </p>
            {plan.referralResult && <p className="mt-1 text-xs text-muted-foreground">Kết quả chuyển tuyến: {plan.referralResult}</p>}
            <p className="mt-1 text-xs text-muted-foreground">
              Phiên bản {plan.version} · {plan.editor.fullName}
            </p>
          </>
        ) : (
          <p className="text-[13px] text-muted-foreground">Chưa có kế hoạch. Ghi phiên tham vấn để đặt kế hoạch.</p>
        )}
      </div>

      <div className="mb-7">
        <SectionLabel>Lịch sử</SectionLabel>
        <ol className="divide-y divide-line border-t border-line text-[13px]">
          {buildHistory(p).map((e) => (
            <li key={e.key} className="flex items-baseline gap-3 py-2.5">
              <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{fmtDate(e.at)}</span>
              <span className="min-w-0">{e.content}</span>
            </li>
          ))}
        </ol>
      </div>

      {p.status !== "CLOSED" && (
        <div className="flex flex-wrap gap-3">
          {toRecord ? (
            <Link href={`/appointments/${toRecord.appointmentId}/session`} className={buttonClass.primary}>
              Ghi phiên tham vấn
            </Link>
          ) : (
            <Link href="/appointments" className={buttonClass.primary} title="Hồ sơ chưa có buổi hẹn cần ghi">
              Xem lịch hẹn
            </Link>
          )}
          <Link href={`/alerts/new?student=${p.studentId}&profile=${p.profileId}`} className={buttonClass.quiet}>
            Khởi tạo cảnh báo khẩn
          </Link>
        </div>
      )}
    </section>
  )
}
