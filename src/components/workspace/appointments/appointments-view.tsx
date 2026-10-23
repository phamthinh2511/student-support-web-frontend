"use client"

import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { dateTimeFmt, slotLabel, timeFmt, toISODate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { mockCounselorApi } from "@/mocks"
import type { ApiError, AppointmentListItem } from "@/types"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { Chip, EmptyState, SkeletonRows } from "../panel"
import { AppointmentStatusChip } from "../status"
import { useCounselorReady } from "../workspace-providers"

type Row = AppointmentListItem & { recontacted: boolean }

type Pending =
  | { kind: "reject"; appt: Row }
  | { kind: "cancel-reschedule"; appt: Row }
  | { kind: "no-show"; appt: Row }
  | null

const th = "px-3 py-2.5 text-xs font-semibold whitespace-nowrap"
const td = "px-3 py-3"

export function AppointmentsView() {
  const ready = useCounselorReady()
  const qc = useQueryClient()
  const list = useQuery({ enabled: ready, queryKey: ["appointments"], queryFn: mockCounselorApi.listAppointments })
  const [pending, setPending] = useState<Pending>(null)
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)

  const act = useMutation<unknown, ApiError, { run: () => Promise<unknown>; done: string }>({
    mutationFn: ({ run }) => run(),
    onSuccess: (_, { done }) => {
      setMessage({ tone: "success", text: done })
      setPending(null)
      void qc.invalidateQueries({ queryKey: ["appointments"] })
      void qc.invalidateQueries({ queryKey: ["schedule"] })
    },
    onError: (err) => setMessage({ tone: "error", text: err.message }),
  })

  const rows = list.data ?? []
  const today = toISODate(new Date())
  const day = (a: Row) => toISODate(new Date(a.startTime))
  const waiting = rows.filter((a) => a.status === "PENDING" || a.status === "RESCHEDULE_REQUESTED")
  const todays = rows.filter((a) => day(a) === today && ["CONFIRMED", "COMPLETED", "NO_SHOW"].includes(a.status))
  const upcoming = rows.filter((a) => day(a) > today && a.status === "CONFIRMED")
  const needsNote = rows.filter((a) => a.needsSessionNote && day(a) < today)
  const recontact = rows.filter((a) => a.status === "NO_SHOW" && !a.recontacted)
  const cancelled = rows.filter((a) => a.status === "CANCELLED" && day(a) >= today)

  const name = (a: Row) => (
    <span translate="no">
      {a.student.fullName}
      {a.isSubstituteForMe && <Chip className="ml-1.5 bg-secondary-soft text-secondary-ink">Dạy thay {a.counselor.fullName}</Chip>}
    </span>
  )

  return (
    <>
      <PageHeader title="Lịch hẹn" />
      <div aria-live="polite" className="mb-4 empty:hidden">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </div>

      {!list.data ? (
        <SkeletonRows rows={3} className="h-36 rounded-xl" />
      ) : (
        <div className="flex flex-col gap-6">
          <Section title="Chờ xác nhận" count={waiting.length} tone="amber">
            {waiting.length === 0 ? (
              <EmptyState title="Không có lịch nào chờ xác nhận." />
            ) : (
              <Table head={["Sinh viên", "Thời gian", "Lý do / đề nghị", "Gửi lúc", ""]}>
                {waiting.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={td}>{name(a)}</td>
                    <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                    <td className={cn(td, "text-muted-foreground")}>
                      {a.status === "RESCHEDULE_REQUESTED" ? (
                        <>
                          <AppointmentStatusChip status={a.status} /> {a.rescheduleNote}
                        </>
                      ) : (
                        "Sinh viên đặt suất trống"
                      )}
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-muted-foreground tabular-nums")}>{dateTimeFmt.format(new Date(a.createdAt))}</td>
                    <td className={cn(td, "text-right whitespace-nowrap")}>
                      {a.status === "PENDING" ? (
                        <span className="inline-flex gap-2">
                          <button
                            type="button"
                            className={buttonClass.rowPrimary}
                            disabled={act.isPending}
                            onClick={() =>
                              act.mutate({ run: () => mockCounselorApi.confirmAppointment(a.appointmentId), done: `Đã xác nhận lịch với ${a.student.fullName}.` })
                            }
                          >
                            Xác nhận
                          </button>
                          <button type="button" className={buttonClass.rowQuiet} onClick={() => setPending({ kind: "reject", appt: a })}>
                            Từ chối
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex gap-2">
                          <button
                            type="button"
                            className={buttonClass.rowPrimary}
                            disabled={act.isPending}
                            onClick={() =>
                              act.mutate({ run: () => mockCounselorApi.keepAppointment(a.appointmentId), done: `Đã giữ lịch cũ với ${a.student.fullName}.` })
                            }
                          >
                            Giữ lịch cũ
                          </button>
                          <button type="button" className={buttonClass.rowQuiet} onClick={() => setPending({ kind: "cancel-reschedule", appt: a })}>
                            Hủy để đặt lại
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          <Section title="Hôm nay">
            {todays.length === 0 ? (
              <EmptyState title="Hôm nay không có lịch hẹn." href="/schedule" linkLabel="Mở thêm khung giờ" />
            ) : (
              <Table head={["Giờ", "Sinh viên", "Địa điểm", "Trạng thái", ""]}>
                {todays.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={cn(td, "font-medium tabular-nums")}>{timeFmt.format(new Date(a.startTime))}</td>
                    <td className={td}>{name(a)}</td>
                    <td className={cn(td, "text-muted-foreground")}>Phòng tham vấn</td>
                    <td className={td}>
                      <AppointmentStatusChip status={a.status} />
                    </td>
                    <td className={cn(td, "text-right whitespace-nowrap")}>
                      {a.status === "CONFIRMED" ? (
                        <span className="inline-flex gap-2">
                          <Link href={`/appointments/${a.appointmentId}/session`} className={buttonClass.rowPrimary}>
                            Ghi kết quả
                          </Link>
                          <button type="button" className={buttonClass.rowQuiet} onClick={() => setPending({ kind: "no-show", appt: a })}>
                            Vắng mặt
                          </button>
                        </span>
                      ) : a.status === "COMPLETED" ? (
                        <Link href={`/appointments/${a.appointmentId}/session`} className="text-[13px] font-semibold text-primary hover:underline">
                          {a.sessionId ? "Xem phiên" : "Ghi phiên"}
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          {needsNote.length > 0 && (
            <Section title="Chưa ghi phiên" count={needsNote.length} tone="blue">
              <Table head={["Sinh viên", "Buổi đã diễn ra", ""]}>
                {needsNote.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={td}>{name(a)}</td>
                    <td className={cn(td, "tabular-nums")}>{slotLabel(a.startTime)}</td>
                    <td className={cn(td, "text-right")}>
                      <Link href={`/appointments/${a.appointmentId}/session`} className={buttonClass.rowPrimary}>
                        Ghi phiên
                      </Link>
                    </td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}

          <Section title="Cần liên hệ lại">
            {recontact.length === 0 ? (
              <EmptyState title="Không có sinh viên vắng hẹn cần gọi lại." />
            ) : (
              <Table head={["Sinh viên", "Lịch bị vắng", "Ghi chú", ""]}>
                {recontact.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={td}>{name(a)}</td>
                    <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                    <td className={td}>Vắng mặt — không phải tình huống khẩn cấp</td>
                    <td className={cn(td, "text-right")}>
                      <button
                        type="button"
                        className={buttonClass.rowQuiet}
                        disabled={act.isPending}
                        onClick={() =>
                          act.mutate({ run: () => mockCounselorApi.markRecontacted(a.appointmentId), done: `Đã ghi nhận liên hệ lại ${a.student.fullName}.` })
                        }
                      >
                        Đã liên hệ lại
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          <Section title="Sắp tới">
            {upcoming.length === 0 ? (
              <EmptyState title="Chưa có lịch hẹn đã xác nhận trong những ngày tới." />
            ) : (
              <Table head={["Thời gian", "Sinh viên", "Trạng thái"]}>
                {upcoming.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                    <td className={td}>{name(a)}</td>
                    <td className={td}>
                      <AppointmentStatusChip status={a.status} />
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          {cancelled.length > 0 && (
            <Section title="Đã hủy gần đây">
              <Table head={["Thời gian", "Sinh viên", "Người hủy", "Lý do"]}>
                {cancelled.map((a) => (
                  <tr key={a.appointmentId}>
                    <td className={cn(td, "whitespace-nowrap tabular-nums")}>{slotLabel(a.startTime)}</td>
                    <td className={td}>{name(a)}</td>
                    <td className={td}>{a.cancelledByRole === "STUDENT" ? "Sinh viên" : "Chuyên viên"}</td>
                    <td className={cn(td, "text-muted-foreground")}>{a.cancelledReason}</td>
                  </tr>
                ))}
              </Table>
            </Section>
          )}
        </div>
      )}

      {pending?.kind === "no-show" && (
        <ConfirmDialog
          open
          title="Đánh dấu vắng mặt?"
          description={`${pending.appt.student.fullName} sẽ vào danh sách cần liên hệ lại. Vắng hẹn không tạo sự kiện khẩn cấp.`}
          confirmLabel="Vắng mặt"
          pending={act.isPending}
          onConfirm={() =>
            act.mutate({ run: () => mockCounselorApi.markNoShow(pending.appt.appointmentId), done: `Đã ghi nhận ${pending.appt.student.fullName} vắng mặt.` })
          }
          onClose={() => setPending(null)}
        />
      )}
      {(pending?.kind === "reject" || pending?.kind === "cancel-reschedule") && (
        <ReasonDialog
          appt={pending.appt}
          title={pending.kind === "reject" ? "Từ chối lịch hẹn" : "Hủy để sinh viên đặt lại"}
          pending={act.isPending}
          error={act.error}
          onConfirm={(reason) =>
            act.mutate({
              run: () => mockCounselorApi.cancelAppointment(pending.appt.appointmentId, reason),
              done: `Đã hủy lịch với ${pending.appt.student.fullName}; suất được mở lại.`,
            })
          }
          onClose={() => {
            setPending(null)
            act.reset()
          }}
        />
      )}
    </>
  )
}

function Section({ title, count, tone, children }: { title: string; count?: number; tone?: "amber" | "blue"; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {count !== undefined && count > 0 && (
          <span
            className={cn(
              "grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
              tone === "amber" ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200" : "bg-secondary-soft text-secondary-ink",
            )}
          >
            {count}
          </span>
        )}
      </div>
      {children}
    </Card>
  )
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <table className="w-full min-w-[640px] text-left text-[13px]">
        <thead>
          <tr className="border-b border-line bg-surface-low/70 text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} scope="col" className={th}>
                {h || <span className="sr-only">Thao tác</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  )
}

function ReasonDialog({
  appt,
  title,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  appt: Row
  title: string
  pending: boolean
  error: ApiError | null
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState("")
  const err = error?.fieldErrors?.reason?.[0]
  return (
    <ConfirmDialog
      open
      title={title}
      description={`${appt.student.fullName} · ${slotLabel(appt.startTime)}. Sinh viên nhận thông báo kèm lý do.`}
      confirmLabel="Xác nhận hủy"
      tone="danger"
      pending={pending}
      onConfirm={() => onConfirm(reason)}
      onClose={onClose}
    >
      <Field id="cancel-reason" label="Lý do" error={err}>
        <textarea
          {...describedBy("cancel-reason", err)}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: trùng lịch công tác, đề xuất chọn suất khác…"
          autoFocus
          className={cn(controlClass, "h-auto min-h-24 py-2.5")}
        />
      </Field>
    </ConfirmDialog>
  )
}

