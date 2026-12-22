"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ChevronRight, Info, UserPlus } from "lucide-react"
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
import { TemporaryPasswordDialog } from "./temporary-password-dialog"

const PAGE_SIZE = 20
const REASON_HINT = "Bắt buộc, được ghi vào nhật ký hệ thống."

const STATUS_TONE: Record<UserStatus, string> = {
  PENDING: "bg-secondary-soft text-secondary-ink",
  ACTIVE: "bg-primary-soft text-accent-foreground",
  LOCKED: "bg-sos-soft text-sos-ink",
  SUSPENDED: "bg-surface-container text-foreground",
}

const STATUS_PILLS: { value: "" | UserStatus; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "PENDING", label: "Chờ kích hoạt" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "LOCKED", label: "Đã khóa" },
  { value: "SUSPENDED", label: "Tạm ngưng" },
]

const isRole = (v: string | null): v is UserRole => !!v && v in UserRole
const isStatus = (v: string | null): v is UserStatus => !!v && v in UserStatus

type Action = "activate" | "unlock" | "lock" | "reject"
type Pending = { kind: Action; user: AdminUserListItem } | null

const ACTION_COPY: Record<Action, { title: string; confirm: string; softDanger: boolean; done: string }> = {
  activate: { title: "Kích hoạt tài khoản này?", confirm: "Kích hoạt", softDanger: false, done: "Đã kích hoạt" },
  unlock: { title: "Mở khóa tài khoản này?", confirm: "Mở khóa", softDanger: false, done: "Đã mở khóa" },
  lock: { title: "Khóa tài khoản này?", confirm: "Khóa tài khoản", softDanger: true, done: "Đã khóa" },
  reject: { title: "Từ chối tài khoản này?", confirm: "Từ chối tài khoản", softDanger: true, done: "Đã từ chối" },
}

export function AccountsView() {
  const ready = useAdminReady()
  const { params, set } = useSearchParamState()
  const q = params.get("q") ?? ""
  const role = isRole(params.get("role")) ? (params.get("role") as UserRole) : undefined
  const status = isStatus(params.get("status")) ? (params.get("status") as UserStatus) : undefined
  const rawPage = Number(params.get("page"))
  const currentPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1

  const me = useAuthStore(selectUser)
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState(q)
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUserListItem | null>(null)
  const [resetTarget, setResetTarget] = useState<AdminUserListItem | null>(null)
  const [resetReason, setResetReason] = useState("")
  const [confirm, setConfirm] = useState<Pending>(null)
  const [reason, setReason] = useState("")
  const [selectedPendingIds, setSelectedPendingIds] = useState<number[]>([])
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchReason, setBatchReason] = useState("")
  const [created, setCreated] = useState<CreatedAccount | null>(null)
  const [tempPwTitle, setTempPwTitle] = useState("Mật khẩu tạm của tài khoản mới")

  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    setSearchInput(q)
  }, [q])
  useEffect(() => () => clearTimeout(debounce.current), [])

  const stats = useQuery({
    enabled: ready,
    queryKey: ["admin", "users", "stats"],
    queryFn: () => adminUsersApi.stats(),
  })

  const users = useQuery({
    enabled: ready,
    queryKey: ["admin", "users", { q, role, status, page: currentPage }],
    queryFn: () => adminUsersApi.listPage({ q, role, status, page: currentPage - 1, size: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  })

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "users"] })
    void qc.invalidateQueries({ queryKey: ["admin", "logs"] })
  }

  const clearSelection = () => setSelectedPendingIds([])

  const act = useMutation<unknown, ApiError, { kind: Action; user: AdminUserListItem; reason: string }>({
    mutationFn: ({ kind, user, reason: r }) =>
      kind === "reject"
        ? adminUsersApi.reject(user.userId, r)
        : adminUsersApi.setStatus(user.userId, kind === "lock" ? "LOCKED" : "ACTIVE", r),
    onSuccess: (_res, { kind, user }) => {
      const doneText = user.status === "SUSPENDED" && kind === "unlock" ? "Đã kích hoạt lại" : ACTION_COPY[kind].done
      toast.success(`${doneText} tài khoản ${user.username}.`)
      closeConfirm()
      clearSelection()
      refresh()
    },
  })

  const batchActivate = useMutation<
    { ok: number; fail: number },
    ApiError,
    { ids: number[]; reason: string }
  >({
    mutationFn: async ({ ids, reason: r }) => {
      const results = await Promise.allSettled(ids.map((id) => adminUsersApi.setStatus(id, "ACTIVE", r)))
      const ok = results.filter((res) => res.status === "fulfilled").length
      return { ok, fail: results.length - ok }
    },
    onSuccess: ({ ok, fail }) => {
      setBatchOpen(false)
      setBatchReason("")
      clearSelection()
      if (fail === 0) toast.success(`Đã kích hoạt ${ok} tài khoản.`)
      else toast.warning(`Đã kích hoạt ${ok} tài khoản, ${fail} tài khoản thất bại.`)
      refresh()
    },
  })

  const resetPw = useMutation<
    { account: AdminUserListItem; temporaryPassword: string },
    ApiError,
    { user: AdminUserListItem; reason: string }
  >({
    mutationFn: ({ user, reason: r }) => adminUsersApi.resetPassword(user.userId, r),
    onSuccess: (res) => {
      setResetTarget(null)
      setResetReason("")
      setTempPwTitle(`Mật khẩu tạm mới cho ${res.account.username}`)
      setCreated({ user: res.account, temporaryPassword: res.temporaryPassword })
      toast.success(`Đã đặt lại mật khẩu cho tài khoản ${res.account.username}.`)
      refresh()
    },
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

  const clearFilters = () => {
    clearTimeout(debounce.current)
    setSearchInput("")
    clearSelection()
    set({ q: null, role: null, status: null, page: null })
  }

  const pageData = users.data
  const rows = pageData?.items ?? []
  const totalElements = pageData?.totalElements ?? 0
  const totalPages = pageData?.totalPages ?? 1
  const pendingRows = rows.filter((u) => u.status === "PENDING" && u.userId !== me?.userId)
  const hasFilters = Boolean(q || role || status)

  const togglePendingId = (userId: number) => {
    setSelectedPendingIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]))
  }

  const statusCount = (val: "" | UserStatus) => {
    if (!stats.data) return undefined
    if (val === "") return stats.data.total
    return stats.data.totalByStatus[val] ?? 0
  }

  const isSuspendedUnlock = confirm?.kind === "unlock" && confirm.user.status === "SUSPENDED"
  const confirmTitle = !confirm
    ? ""
    : isSuspendedUnlock
      ? "Kích hoạt lại tài khoản này?"
      : ACTION_COPY[confirm.kind].title
  const confirmLabel = !confirm
    ? ""
    : isSuspendedUnlock
      ? "Kích hoạt lại"
      : ACTION_COPY[confirm.kind].confirm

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
          <button type="button" disabled={busy} onClick={() => openConfirm("reject", u)} className={buttonClass.rowDestructive}>
            Từ chối
          </button>
        </>
      ) : u.status === "ACTIVE" ? (
        <button type="button" disabled={busy} onClick={() => openConfirm("lock", u)} className={buttonClass.rowDestructive}>
          Khóa
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => openConfirm("unlock", u)} className={buttonClass.rowQuiet}>
          {u.status === "SUSPENDED" ? "Kích hoạt lại" : "Mở khóa"}
        </button>
      )}
    </>
  )

  return (
    <>
      <PageHeader
        title="Tài khoản người dùng"
        actions={
          <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass.primary}>
            <UserPlus aria-hidden className="size-4" />
            Tạo tài khoản chuyên viên
          </button>
        }
      />

      <div className="space-y-4">
        <Card className="space-y-4">
          {/* Status filter pills */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc nhanh theo trạng thái tài khoản">
            {STATUS_PILLS.map((pill) => {
              const active = (status ?? "") === pill.value
              const count = statusCount(pill.value)
              return (
                <button
                  key={pill.value || "ALL"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    clearSelection()
                    set({ status: pill.value || null, page: null })
                  }}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors lg:min-h-9",
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-card"
                      : "border-input bg-card text-foreground hover:bg-surface-low",
                  )}
                >
                  <span>{pill.label}</span>
                  {count !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs leading-none tabular-nums",
                        active ? "bg-primary-hover/80 text-primary-foreground" : "bg-surface-low text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <form
            role="search"
            aria-label="Lọc tài khoản"
            onSubmit={(e) => e.preventDefault()}
            className="grid grid-cols-1 items-end gap-4 lg:grid-cols-[minmax(0,1fr)_200px_200px_auto]"
          >
            <Field id="search-account" label="Tìm tài khoản">
              <input
                id="search-account"
                name="q"
                type="search"
                value={searchInput}
                autoComplete="off"
                spellCheck={false}
                placeholder="Tên đăng nhập, họ tên, MSSV hoặc email…"
                onChange={(e) => {
                  const value = e.currentTarget.value
                  setSearchInput(value)
                  clearTimeout(debounce.current)
                  debounce.current = setTimeout(() => {
                    clearSelection()
                    set({ q: value.trim() || null, page: null })
                  }, 300)
                }}
                className={controlClass}
              />
            </Field>
            <Field id="role-filter" label="Vai trò">
              <select
                id="role-filter"
                value={role ?? ""}
                onChange={(e) => {
                  clearSelection()
                  set({ role: e.target.value || null, page: null })
                }}
                className={selectClass}
              >
                <option value="">Tất cả</option>
                {Object.values(UserRole).map((r) => (
                  <option key={r} value={r}>
                    {USER_ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="status-filter" label="Trạng thái">
              <select
                id="status-filter"
                value={status ?? ""}
                onChange={(e) => {
                  clearSelection()
                  set({ status: e.target.value || null, page: null })
                }}
                className={selectClass}
              >
                <option value="">Tất cả</option>
                {Object.values(UserStatus).map((s) => (
                  <option key={s} value={s}>
                    {USER_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className={buttonClass.quiet}>
                Xóa bộ lọc
              </button>
            )}
          </form>

          {selectedPendingIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary-soft/50 px-3.5 py-2.5 text-sm">
              <span className="font-medium text-accent-foreground">
                Đã chọn <b className="tabular-nums">{selectedPendingIds.length}</b> tài khoản chờ kích hoạt
              </span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={clearSelection} className={buttonClass.rowQuiet}>
                  Bỏ chọn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    batchActivate.reset()
                    setBatchReason("")
                    setBatchOpen(true)
                  }}
                  className={buttonClass.rowPrimary}
                >
                  Kích hoạt đã chọn ({selectedPendingIds.length})
                </button>
              </div>
            </div>
          )}

          {users.isPending ? (
            <div role="status" aria-label="Đang tải danh sách tài khoản…" className="h-64 rounded-lg bg-surface-low motion-safe:animate-pulse" />
          ) : users.isError ? (
            <div className="space-y-3">
              <Notice tone="error">{(users.error as unknown as ApiError)?.message ?? "Không tải được danh sách tài khoản."}</Notice>
              <button type="button" onClick={() => void users.refetch()} className={buttonClass.quiet}>
                Thử lại
              </button>
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-lg bg-surface-low p-6 text-sm">
              <p className="font-medium">Không có tài khoản khớp bộ lọc.</p>
              {hasFilters && (
                <button type="button" onClick={clearFilters} className={cn(buttonClass.rowQuiet, "mt-3")}>
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              {users.isFetching && <div aria-hidden className="h-0.5 w-full rounded bg-primary/40 motion-safe:animate-pulse" />}

              {/* Mobile card list */}
              <ul className="space-y-2.5 lg:hidden">
                {rows.map((u) => {
                  const self = u.userId === me?.userId
                  const busy = act.isPending && act.variables?.user.userId === u.userId
                  const canSelect = u.status === "PENDING" && !self
                  return (
                    <li key={u.userId} className="rounded-lg border border-line bg-card p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {canSelect && (
                            <input
                              type="checkbox"
                              checked={selectedPendingIds.includes(u.userId)}
                              onChange={() => togglePendingId(u.userId)}
                              aria-label={`Chọn tài khoản ${u.username}`}
                              className="size-4 shrink-0 accent-primary"
                            />
                          )}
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

              {/* Desktop table */}
              <div className="hidden overflow-x-auto overscroll-x-contain rounded-lg border border-line lg:block">
                <SlidingTableHover>
                  <table className="w-full border-collapse text-left text-[13px] leading-[18px]">
                    <thead>
                      <tr className="border-b border-line bg-surface-low text-xs font-semibold whitespace-nowrap text-muted-foreground">
                        {pendingRows.length > 0 && (
                          <th scope="col" className="w-10 px-3 py-2.5">
                            <input
                              type="checkbox"
                              aria-label="Chọn tất cả tài khoản chờ kích hoạt trên trang này"
                              checked={pendingRows.every((u) => selectedPendingIds.includes(u.userId))}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPendingIds((prev) => [...new Set([...prev, ...pendingRows.map((u) => u.userId)])])
                                } else {
                                  const pageIds = new Set(pendingRows.map((u) => u.userId))
                                  setSelectedPendingIds((prev) => prev.filter((id) => !pageIds.has(id)))
                                }
                              }}
                              className="size-4 accent-primary"
                            />
                          </th>
                        )}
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
                    <tbody className="divide-y divide-line">
                      {rows.map((u) => {
                        const self = u.userId === me?.userId
                        const busy = act.isPending && act.variables?.user.userId === u.userId
                        const canSelect = u.status === "PENDING" && !self
                        return (
                          <tr key={u.userId} className="group">
                            {pendingRows.length > 0 && (
                              <td className="px-3 py-3">
                                {canSelect && (
                                  <input
                                    type="checkbox"
                                    checked={selectedPendingIds.includes(u.userId)}
                                    onChange={() => togglePendingId(u.userId)}
                                    aria-label={`Chọn tài khoản ${u.username}`}
                                    className="size-4 accent-primary"
                                  />
                                )}
                              </td>
                            )}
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

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <ResultCount count={totalElements} noun="tài khoản" />
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage <= 1 || users.isFetching}
                      onClick={() => {
                        clearSelection()
                        set({ page: currentPage - 1 <= 1 ? null : String(currentPage - 1) })
                      }}
                      className={buttonClass.rowQuiet}
                    >
                      <ChevronLeft aria-hidden className="mr-1 size-4" />
                      Trang trước
                    </button>
                    <span className="px-1 text-xs font-medium text-muted-foreground tabular-nums">
                      Trang {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages || users.isFetching}
                      onClick={() => {
                        clearSelection()
                        set({ page: String(currentPage + 1) })
                      }}
                      className={buttonClass.rowQuiet}
                    >
                      Trang sau
                      <ChevronRight aria-hidden className="ml-1 size-4" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>

        <aside aria-label="Lưu ý phân quyền" className="flex items-start gap-2.5 rounded-lg border border-secondary/20 bg-secondary-soft p-3.5 text-[13px] leading-5 text-secondary-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            Chỉ cấp vai trò Chuyên viên theo phân công đã được đơn vị phê duyệt. Quản trị viên không truy cập nội dung tham vấn, không sửa đánh giá và
            không gửi cảnh báo.
          </p>
        </aside>
      </div>

      {/* Confirm single status action */}
      <ConfirmDialog
        open={confirm !== null}
        tone={confirm && ACTION_COPY[confirm.kind].softDanger ? "softDanger" : "primary"}
        title={confirmTitle}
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
        confirmLabel={confirmLabel}
        pending={act.isPending}
        confirmDisabled={!reason.trim()}
        onConfirm={() => confirm && act.mutate({ kind: confirm.kind, user: confirm.user, reason: reason.trim() })}
        onClose={closeConfirm}
      >
        <Field id="action-reason" label="Lý do" hint={REASON_HINT} error={act.error?.fieldErrors?.reason?.[0]}>
          <textarea
            {...describedBy("action-reason", act.error?.fieldErrors?.reason?.[0], REASON_HINT)}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
            className={cn(controlClass, "h-auto min-h-20 py-2.5")}
          />
        </Field>
        {act.error && !act.error.fieldErrors?.reason && (
          <div aria-live="polite" className="mt-3">
            <Notice tone="error">{act.error.message}</Notice>
          </div>
        )}
      </ConfirmDialog>

      {/* Batch activate dialog */}
      <ConfirmDialog
        open={batchOpen}
        tone="primary"
        title={`Kích hoạt ${selectedPendingIds.length} tài khoản đã chọn?`}
        description="Các tài khoản đã chọn sẽ được kích hoạt với cùng một lý do ghi vào nhật ký hệ thống."
        confirmLabel={`Kích hoạt (${selectedPendingIds.length})`}
        pending={batchActivate.isPending}
        confirmDisabled={!batchReason.trim()}
        onConfirm={() => batchActivate.mutate({ ids: selectedPendingIds, reason: batchReason.trim() })}
        onClose={() => {
          setBatchOpen(false)
          setBatchReason("")
        }}
      >
        <Field id="batch-reason" label="Lý do kích hoạt" hint={REASON_HINT}>
          <textarea
            {...describedBy("batch-reason", undefined, REASON_HINT)}
            value={batchReason}
            onChange={(e) => setBatchReason(e.target.value)}
            maxLength={500}
            autoFocus
            className={cn(controlClass, "h-auto min-h-20 py-2.5")}
          />
        </Field>
        {batchActivate.error && (
          <div aria-live="polite">
            <Notice tone="error">{batchActivate.error.message}</Notice>
          </div>
        )}
      </ConfirmDialog>

      {/* Close Drawer BEFORE opening ConfirmDialog to avoid nested focus traps */}
      <AccountDetailDrawer
        user={selectedUser}
        isSelf={selectedUser?.userId === me?.userId}
        onClose={() => setSelectedUser(null)}
        onAction={(kind, user) => {
          setSelectedUser(null)
          openConfirm(kind, user)
        }}
        onResetPassword={(user) => {
          setSelectedUser(null)
          resetPw.reset()
          setResetReason("")
          setResetTarget(user)
        }}
      />

      {/* Reset password dialog */}
      <ConfirmDialog
        open={resetTarget !== null}
        tone="softDanger"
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
        <Field
          id="reset-reason"
          label="Lý do"
          hint={REASON_HINT}
          error={resetPw.error?.fieldErrors?.reason?.[0]}
        >
          <textarea
            {...describedBy("reset-reason", resetPw.error?.fieldErrors?.reason?.[0], REASON_HINT)}
            value={resetReason}
            onChange={(e) => setResetReason(e.target.value)}
            maxLength={500}
            autoFocus
            className={cn(controlClass, "h-auto min-h-20 py-2.5")}
          />
        </Field>
        <div aria-live="polite" className="empty:hidden">
          {resetPw.error && !resetPw.error.fieldErrors?.reason && <Notice tone="error">{resetPw.error.message}</Notice>}
        </div>
      </ConfirmDialog>

      <CreateCounselorDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(res) => {
          setCreateOpen(false)
          toast.success(`Đã tạo tài khoản chuyên viên ${res.user.username} (${res.user.fullName}).`)
          setTempPwTitle("Mật khẩu tạm của tài khoản mới")
          if (res.temporaryPassword) setCreated(res)
          refresh()
        }}
      />

      <TemporaryPasswordDialog
        account={created}
        title={tempPwTitle}
        onAcknowledge={() => setCreated(null)}
      />
    </>
  )
}
