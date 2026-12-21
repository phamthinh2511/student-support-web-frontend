"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Info, UserPlus } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { UserAvatar } from "@/components/common/user-avatar"
import { USER_ROLE_LABEL, USER_STATUS_LABEL } from "@/lib/domain/labels"
import { dateFmt, parseApiDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { SlidingTableHover } from "@/components/common/sliding-hover"
import { adminUsersApi, type CreatedAccount } from "@/lib/api/admin-users"
import { useAdminReady } from "../admin-providers"
import { selectUser, useAuthStore } from "@/stores"
import { UserRole, UserStatus, type AdminUserListItem, type ApiError } from "@/types"
import { Chip } from "../../workspace/panel"
import { buttonClass, Card, ConfirmDialog, controlClass, describedBy, Field, Notice, PageHeader, ResultCount, selectClass, useSearchParamState } from "@/components/common/ui"
import { AccountDetailDrawer } from "./account-detail-drawer"
import { CreateCounselorDialog } from "./create-counselor-dialog"

const STATUS_TONE: Record<UserStatus, string> = {
  PENDING: "bg-secondary-soft text-secondary-ink",
  ACTIVE: "bg-primary-soft text-accent-foreground",
  LOCKED: "bg-sos-soft text-sos-ink",
  SUSPENDED: "bg-surface-container text-foreground",
}

const isRole = (v: string | null): v is UserRole => !!v && v in UserRole
const isStatus = (v: string | null): v is UserStatus => !!v && v in UserStatus

type Action = "activate" | "unlock" | "lock" | "reject"
type Pending = { kind: Action; user: AdminUserListItem } | null

/** Nội dung hộp xác nhận theo thao tác. BE bắt buộc lý do cho mọi thay đổi trạng thái (ghi System_Logs). */
const ACTION_COPY: Record<Action, { title: string; confirm: string; danger: boolean; done: string }> = {
  activate: { title: "Kích hoạt tài khoản này?", confirm: "Kích hoạt", danger: false, done: "Đã kích hoạt" },
  unlock: { title: "Mở khóa tài khoản này?", confirm: "Mở khóa", danger: false, done: "Đã mở khóa" },
  lock: { title: "Khóa tài khoản này?", confirm: "Khóa tài khoản", danger: true, done: "Đã khóa" },
  reject: { title: "Từ chối tài khoản này?", confirm: "Từ chối tài khoản", danger: true, done: "Đã từ chối" },
}

export function AccountsView() {
  const ready = useAdminReady()
  const { params, set } = useSearchParamState()
  const q = params.get("q") ?? ""
  const role = isRole(params.get("role")) ? (params.get("role") as UserRole) : undefined
  const status = isStatus(params.get("status")) ? (params.get("status") as UserStatus) : undefined

  const me = useAuthStore(selectUser)
  const qc = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUserListItem | null>(null)
  const [resetTarget, setResetTarget] = useState<AdminUserListItem | null>(null)
  const [resetReason, setResetReason] = useState("")
  const [confirm, setConfirm] = useState<Pending>(null)
  const [reason, setReason] = useState("")
  const [created, setCreated] = useState<CreatedAccount | null>(null)
  const [tempPwTitle, setTempPwTitle] = useState("Mật khẩu tạm của tài khoản mới")
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)

  const users = useQuery({
    enabled: ready,
    queryKey: ["admin", "users", { q, role, status }],
    queryFn: () => adminUsersApi.list({ q, role, status }),
    placeholderData: (prev) => prev,
  })

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "users"] })
    void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
  }
  const onError = (err: ApiError) => setMessage({ tone: "error", text: err.message })

  const act = useMutation<unknown, ApiError, { kind: Action; user: AdminUserListItem; reason: string }>({
    mutationFn: ({ kind, user, reason }) =>
      kind === "reject" ? adminUsersApi.reject(user.userId, reason) : adminUsersApi.setStatus(user.userId, kind === "lock" ? "LOCKED" : "ACTIVE", reason),
    onSuccess: (_res, { kind, user }) => {
      const msg = `${ACTION_COPY[kind].done} tài khoản ${user.username}.`
      setMessage({ tone: "success", text: msg })
      toast.success(msg)
      closeConfirm()
      setSelectedUser((prev) =>
        prev && prev.userId === user.userId
          ? kind === "reject"
            ? null
            : { ...prev, status: kind === "lock" ? "LOCKED" : "ACTIVE" }
          : prev,
      )
      refresh()
    },
    onError,
  })

  const resetPw = useMutation<{ account: AdminUserListItem; temporaryPassword: string }, ApiError, { user: AdminUserListItem; reason: string }>({
    mutationFn: ({ user, reason }) => adminUsersApi.resetPassword(user.userId, reason),
    onSuccess: (res) => {
      setResetTarget(null)
      setResetReason("")
      setTempPwTitle(`Mật khẩu tạm mới cho ${res.account.username}`)
      setCreated({ user: res.account, temporaryPassword: res.temporaryPassword })
      const msg = `Đã đặt lại mật khẩu cho tài khoản ${res.account.username}.`
      setMessage({ tone: "success", text: msg })
      toast.success(msg)
      refresh()
    },
    onError,
  })

  function openConfirm(kind: Action, user: AdminUserListItem) {
    act.reset()
    setReason("")
    setConfirm({ kind, user })
  }
  function closeConfirm() {
    setConfirm(null)
    setReason("")
  }

  // Ô tìm kiếm không điều khiển: chỉ đẩy lên URL sau khi ngừng gõ 300ms.
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(debounce.current), [])

  const rows = users.data ?? []

  return (
    <>
      <PageHeader
        title="Tài khoản"
        actions={
          <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass.primary}>
            <UserPlus aria-hidden className="size-4" />
            Tạo tài khoản chuyên viên
          </button>
        }
      />

      <div className="space-y-4">
        <div aria-live="polite">{message && <Notice tone={message.tone}>{message.text}</Notice>}</div>

        <Card>
          <form role="search" onSubmit={(e) => e.preventDefault()} className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_200px_200px]">
            <Field id="search-account" label="Tìm tài khoản">
              <input
                id="search-account"
                name="q"
                type="search"
                defaultValue={q}
                autoComplete="off"
                spellCheck={false}
                placeholder="Tên đăng nhập hoặc họ tên…"
                onChange={(e) => {
                  const value = e.currentTarget.value
                  clearTimeout(debounce.current)
                  debounce.current = setTimeout(() => set({ q: value.trim() || null }), 300)
                }}
                className={controlClass}
              />
            </Field>
            <Field id="role-filter" label="Vai trò">
              <select id="role-filter" value={role ?? ""} onChange={(e) => set({ role: e.target.value || null })} className={selectClass}>
                <option value="">Tất cả</option>
                {Object.values(UserRole).map((r) => (
                  <option key={r} value={r}>
                    {USER_ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="status-filter" label="Trạng thái">
              <select id="status-filter" value={status ?? ""} onChange={(e) => set({ status: e.target.value || null })} className={selectClass}>
                <option value="">Tất cả</option>
                {Object.values(UserStatus).map((s) => (
                  <option key={s} value={s}>
                    {USER_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
          </form>

          {users.isPending ? (
            <div role="status" aria-label="Đang tải danh sách tài khoản…" className="h-64 rounded-lg bg-surface-low" />
          ) : users.isError ? (
            <Notice tone="error">Không tải được danh sách tài khoản. Tải lại trang để thử lại.</Notice>
          ) : rows.length === 0 ? (
            <div className="rounded-lg bg-surface-low p-6 text-sm">
              <p className="font-medium">Không có tài khoản khớp bộ lọc.</p>
              <button type="button" onClick={() => set({ q: null, role: null, status: null })} className="mt-2 text-[13px] font-medium text-primary hover:underline">
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            <>
              {(() => {
                const renderRowActions = (u: AdminUserListItem, self: boolean, busy: boolean) => (
                  <>
                    <button type="button" onClick={() => setSelectedUser(u)} className={buttonClass.rowQuiet}>
                      Chi tiết
                    </button>
                    {self ? (
                      <Chip>Tài khoản của bạn</Chip>
                    ) : u.status === "PENDING" ? (
                      <>
                        <button type="button" disabled={busy} onClick={() => openConfirm("activate", u)} className={buttonClass.rowPrimary}>
                          Kích hoạt
                        </button>
                        <button type="button" disabled={busy} onClick={() => openConfirm("reject", u)} className={buttonClass.rowQuiet}>
                          Từ chối
                        </button>
                      </>
                    ) : u.status === "ACTIVE" ? (
                      <button type="button" disabled={busy} onClick={() => openConfirm("lock", u)} className={buttonClass.rowQuiet}>
                        Khóa
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => openConfirm("unlock", u)} className={buttonClass.rowQuiet}>
                        Mở khóa
                      </button>
                    )}
                  </>
                )

                return (
                  <>
                    <ul className="space-y-2.5 lg:hidden">
                      {rows.map((u) => {
                        const self = u.userId === me?.userId
                        const busy = act.isPending && act.variables?.user.userId === u.userId
                        return (
                          <li key={u.userId} className="rounded-lg border border-line bg-card p-3.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <UserAvatar src={u.avatarUrl} name={u.fullName} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold break-all tabular-nums" translate="no">
                                    {u.username}
                                  </p>
                                  <p className="mt-0.5 text-[13px] break-words text-foreground">{u.fullName}</p>
                                </div>
                              </div>
                              <Chip className={STATUS_TONE[u.status]}>{USER_STATUS_LABEL[u.status]}</Chip>
                            </div>
                            <p className="mt-2 text-xs text-muted-foreground">
                              {USER_ROLE_LABEL[u.role]} · <span className="tabular-nums">Tạo {dateFmt.format(parseApiDate(u.createdAt))}</span>
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
                              {renderRowActions(u, self, busy)}
                            </div>
                          </li>
                        )
                      })}
                    </ul>

                    <div className="hidden overflow-x-auto overscroll-x-contain rounded-lg border border-line lg:block">
                      <SlidingTableHover>
                      <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                        <thead>
                          <tr className="border-b border-line bg-surface-low text-xs font-semibold whitespace-nowrap text-muted-foreground">
                            <th scope="col" className="px-3.5 py-2.5">Tên đăng nhập</th>
                            <th scope="col" className="px-3.5 py-2.5">Họ tên</th>
                            <th scope="col" className="px-3.5 py-2.5">Vai trò</th>
                            <th scope="col" className="px-3.5 py-2.5">Trạng thái</th>
                            <th scope="col" className="px-3.5 py-2.5">Tạo lúc</th>
                            <th scope="col" className="px-3.5 py-2.5 text-right">
                              <span className="sr-only">Thao tác</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className={cn("divide-y divide-line", users.isFetching && "opacity-70")}>
                          {rows.map((u) => {
                            const self = u.userId === me?.userId
                            const busy = act.isPending && act.variables?.user.userId === u.userId
                            return (
                              <tr key={u.userId} className="group">
                                <td className="max-w-[220px] px-3.5 py-3 font-medium [overflow-wrap:anywhere] tabular-nums" translate="no">
                                  {u.username}
                                </td>
                                <td title={u.fullName} className="max-w-[240px] px-3.5 py-3">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <UserAvatar src={u.avatarUrl} name={u.fullName} size="sm" />
                                    <span className="truncate">{u.fullName}</span>
                                  </div>
                                </td>
                                <td className="px-3.5 py-3 whitespace-nowrap">{USER_ROLE_LABEL[u.role]}</td>
                                <td className="px-3.5 py-3">
                                  <Chip className={STATUS_TONE[u.status]}>{USER_STATUS_LABEL[u.status]}</Chip>
                                </td>
                                <td className="px-3.5 py-3 whitespace-nowrap tabular-nums">{dateFmt.format(parseApiDate(u.createdAt))}</td>
                                <td className="px-3.5 py-2 text-right whitespace-nowrap">
                                  <div className="flex justify-end gap-2">{renderRowActions(u, self, busy)}</div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                      </SlidingTableHover>
                    </div>
                  </>
                )
              })()}
              <div className="mt-3">
                <ResultCount count={rows.length} noun="tài khoản" />
              </div>
            </>
          )}
        </Card>

        <aside aria-label="Lưu ý phân quyền" className="flex items-start gap-2.5 rounded-lg border border-white/35 bg-secondary-soft/94 p-3.5 text-[13px] leading-5 text-secondary-ink shadow-card backdrop-blur-md">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            Chỉ cấp vai trò Chuyên viên theo phân công đã được đơn vị phê duyệt. Quản trị viên không truy cập nội dung tham vấn, không sửa đánh giá và
            không gửi cảnh báo.
          </p>
        </aside>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        tone={confirm && ACTION_COPY[confirm.kind].danger ? "danger" : "primary"}
        title={confirm ? ACTION_COPY[confirm.kind].title : ""}
        description={
          confirm &&
          (confirm.kind === "reject" ? (
            <>
              Tài khoản <strong translate="no">{confirm.user.username}</strong> ({confirm.user.fullName}) sẽ bị gỡ khỏi danh sách chờ. Người dùng cần đăng ký
              lại nếu muốn dùng hệ thống.
            </>
          ) : confirm.kind === "lock" ? (
            <>
              <strong translate="no">{confirm.user.username}</strong> ({confirm.user.fullName}) sẽ bị đăng xuất khỏi mọi thiết bị và không đăng nhập được cho tới
              khi được mở khóa.
            </>
          ) : (
            <>
              <strong translate="no">{confirm.user.username}</strong> ({confirm.user.fullName}) sẽ đăng nhập được ngay.
            </>
          ))
        }
        confirmLabel={confirm ? ACTION_COPY[confirm.kind].confirm : ""}
        pending={act.isPending}
        confirmDisabled={!reason.trim()}
        onConfirm={() => confirm && act.mutate({ kind: confirm.kind, user: confirm.user, reason: reason.trim() })}
        onClose={closeConfirm}
      >
        <Field id="action-reason" label="Lý do" hint="Bắt buộc, được ghi vào nhật ký hệ thống." error={act.error?.fieldErrors?.reason?.[0]}>
          <textarea
            {...describedBy("action-reason", act.error?.fieldErrors?.reason?.[0], "x")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
            className={cn(controlClass, "h-auto min-h-20 py-2.5")}
          />
        </Field>
        {/* Lỗi từ backend (vd. sinh viên chưa đủ điều kiện kích hoạt) hiện ngay trong hộp thoại, không bị che */}
        {act.error && !act.error.fieldErrors?.reason && (
          <div aria-live="polite" className="mt-3">
            <Notice tone="error">{act.error.message}</Notice>
          </div>
        )}
      </ConfirmDialog>

      <AccountDetailDrawer
        user={selectedUser}
        isSelf={selectedUser?.userId === me?.userId}
        onClose={() => setSelectedUser(null)}
        onAction={(kind, user) => openConfirm(kind, user)}
        onResetPassword={(user) => {
          resetPw.reset()
          setResetReason("")
          setResetTarget(user)
        }}
      />

      <ConfirmDialog
        open={resetTarget !== null}
        tone="danger"
        title={`Đặt lại mật khẩu cho ${resetTarget?.username ?? ""}?`}
        description="Hệ thống sẽ sinh mật khẩu tạm ngẫu nhiên mới (chỉ hiển thị một lần) và đăng xuất tài khoản khỏi mọi thiết bị."
        confirmLabel="Đặt lại mật khẩu"
        pending={resetPw.isPending}
        confirmDisabled={!resetReason.trim()}
        onConfirm={() => resetTarget && resetPw.mutate({ user: resetTarget, reason: resetReason.trim() })}
        onClose={() => {
          setResetTarget(null)
          setResetReason("")
        }}
      >
        <Field id="reset-reason" label="Lý do" hint="Bắt buộc, được ghi vào nhật ký hệ thống.">
          <textarea
            value={resetReason}
            onChange={(e) => setResetReason(e.target.value)}
            maxLength={500}
            autoFocus
            className={cn(controlClass, "h-auto min-h-20 py-2.5")}
          />
        </Field>
        {resetPw.error && <Notice tone="error">{resetPw.error.message}</Notice>}
      </ConfirmDialog>

      <CreateCounselorDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(res) => {
          setCreateOpen(false)
          setMessage({ tone: "success", text: `Đã tạo tài khoản chuyên viên ${res.user.username} (${res.user.fullName}).` })
          setTempPwTitle("Mật khẩu tạm của tài khoản mới")
          if (res.temporaryPassword) setCreated(res)
          refresh()
        }}
      />

      <ConfirmDialog
        open={created !== null}
        title={tempPwTitle}
        description={
          <>
            Gửi mật khẩu này cho <strong translate="no">{created?.user.username}</strong> qua kênh nội bộ. Hệ thống không lưu bản rõ nên chỉ hiển thị một lần;
            chuyên viên nên đổi mật khẩu ngay sau lần đăng nhập đầu.
          </>
        }
        confirmLabel="Đã ghi lại"
        onConfirm={() => setCreated(null)}
        onClose={() => setCreated(null)}
      >
        <p className="rounded-md bg-surface-low px-3.5 py-2.5 font-mono text-base font-semibold tracking-wide select-all" translate="no">
          {created?.temporaryPassword}
        </p>
      </ConfirmDialog>
    </>
  )
}
