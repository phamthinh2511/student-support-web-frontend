"use client"

import { useEffect, useState } from "react"
import { Drawer } from "@base-ui/react/drawer"
import { useQuery } from "@tanstack/react-query"
import { KeyRound, Loader2, ShieldCheck, Star, X } from "lucide-react"
import { UserAvatar } from "@/components/common/user-avatar"
import { buttonClass, Notice } from "@/components/common/ui"
import { Chip } from "@/components/workspace/panel"
import { adminUsersApi } from "@/lib/api/admin-users"
import { ADMIN_COUNSELOR_RATINGS_QUERY_KEY, ratingsApi } from "@/lib/api/ratings"
import { USER_ROLE_LABEL, USER_STATUS_LABEL } from "@/lib/domain/labels"
import { dateFmt, fullDateTimeFmt, parseApiDate } from "@/lib/format"
import type { AdminUserListItem, ApiError, UserStatus } from "@/types"

const STATUS_TONE: Record<UserStatus, string> = {
  PENDING: "bg-secondary-soft text-secondary-ink",
  ACTIVE: "bg-primary-soft text-accent-foreground",
  LOCKED: "bg-sos-soft text-sos-ink",
  SUSPENDED: "bg-surface-container text-foreground",
}

const TARGET_LABEL: Record<string, string> = {
  APPOINTMENT: "Lịch hẹn tham vấn",
  SUPPORT_REQUEST: "Yêu cầu hỗ trợ",
  SOS: "Sự kiện SOS",
}

const GENDER_LABEL: Record<string, string> = {
  MALE: "Nam",
  FEMALE: "Nữ",
  OTHER: "Khác",
}

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium break-words text-foreground">
        {value !== null && value !== undefined && String(value).trim() !== "" ? (
          String(value)
        ) : (
          <span className="font-normal text-muted-foreground">Chưa cập nhật</span>
        )}
      </dd>
    </div>
  )
}

export function AccountDetailDrawer({
  user,
  isSelf,
  onClose,
  onAction,
  onResetPassword,
}: {
  user: AdminUserListItem | null
  isSelf: boolean
  onClose: () => void
  onAction: (kind: "activate" | "unlock" | "lock" | "reject", user: AdminUserListItem) => void
  onResetPassword: (user: AdminUserListItem) => void
}) {
  const [cached, setCached] = useState<{ user: AdminUserListItem; isSelf: boolean } | null>(() =>
    user ? { user, isSelf } : null,
  )

  useEffect(() => {
    if (user !== null) setCached({ user, isSelf })
  }, [user, isSelf])

  const displayUser = user ?? cached?.user ?? null
  const displayIsSelf = user ? isSelf : (cached?.isSelf ?? false)

  const detailQuery = useQuery({
    enabled: user !== null,
    queryKey: ["admin", "users", "detail", user?.userId],
    queryFn: () => adminUsersApi.detail(user!.userId),
  })

  const ratingsQuery = useQuery({
    enabled: user !== null && user.role === "COUNSELOR",
    queryKey: ADMIN_COUNSELOR_RATINGS_QUERY_KEY(user?.userId ?? 0),
    queryFn: () => ratingsApi.adminCounselorRatings(user!.userId),
  })

  const d = detailQuery.data
  const currentStatus: UserStatus | null = d?.status ?? displayUser?.status ?? null

  return (
    <Drawer.Root
      open={user !== null}
      swipeDirection="right"
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setCached(null)
      }}
    >
      {displayUser && (
        <Drawer.Portal>
          <Drawer.Backdrop className="ui-drawer-backdrop fixed inset-0 z-50 bg-ink/40 backdrop-blur-[1px]" />
          <Drawer.Viewport className="ui-drawer-viewport fixed inset-0 z-50 flex justify-end">
            <Drawer.Popup
              aria-label={`Chi tiết tài khoản ${displayUser.username}`}
              className="ui-drawer-panel flex h-full w-full max-w-xl flex-col border-l border-line bg-card shadow-float focus:outline-none"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <UserAvatar src={d?.avatarUrl ?? displayUser.avatarUrl} name={d?.fullName ?? displayUser.fullName} size="lg" />
                  <div className="min-w-0">
                    <Drawer.Title className="truncate text-lg font-semibold text-foreground">
                      {d?.fullName ?? displayUser.fullName}
                    </Drawer.Title>
                    <p className="text-xs text-muted-foreground tabular-nums" translate="no">
                      {displayUser.username} · ID #{displayUser.userId}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <Chip>{USER_ROLE_LABEL[d?.role ?? displayUser.role]}</Chip>
                      {currentStatus && (
                        <Chip className={STATUS_TONE[currentStatus]}>{USER_STATUS_LABEL[currentStatus]}</Chip>
                      )}
                    </div>
                  </div>
                </div>
                <Drawer.Close
                  aria-label="Đóng chi tiết tài khoản"
                  data-base-ui-swipe-ignore
                  className="relative rounded-lg p-1.5 text-muted-foreground transition-colors before:absolute before:-inset-1.5 hover:bg-surface-low hover:text-foreground"
                >
                  <X aria-hidden className="size-5" />
                </Drawer.Close>
              </div>

              {/* Body */}
              <Drawer.Content className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                {detailQuery.isPending ? (
                  <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                    <Loader2 aria-hidden className="mr-2 size-4 motion-safe:animate-spin" />
                    Đang tải thông tin chi tiết…
                  </div>
                ) : detailQuery.isError ? (
                  <div className="space-y-3">
                    <Notice tone="error">
                      {(detailQuery.error as unknown as ApiError)?.message || "Không tải được chi tiết tài khoản."}
                    </Notice>
                    <button type="button" onClick={() => void detailQuery.refetch()} className={buttonClass.quiet}>
                      Thử lại
                    </button>
                  </div>
                ) : (
                  d && (
                    <>
                      <section>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Thông tin tài khoản
                        </h3>
                        <dl className="divide-y divide-line rounded-xl border border-line bg-surface-low/40 px-4">
                          <DetailRow label="Tên đăng nhập" value={d.username} />
                          <DetailRow label="Họ tên" value={d.fullName} />
                          <DetailRow label="Vai trò" value={USER_ROLE_LABEL[d.role]} />
                          <DetailRow label="Trạng thái" value={USER_STATUS_LABEL[d.status]} />
                          <DetailRow label="Ngày tạo" value={d.createdAt ? fullDateTimeFmt.format(parseApiDate(d.createdAt)) : null} />
                          <DetailRow label="Cập nhật gần nhất" value={d.updatedAt ? fullDateTimeFmt.format(parseApiDate(d.updatedAt)) : null} />
                        </dl>
                      </section>

                      {d.role === "COUNSELOR" && (
                        <>
                          <section>
                            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Thông tin chuyên viên
                            </h3>
                            <dl className="divide-y divide-line rounded-xl border border-line bg-surface-low/40 px-4">
                              <DetailRow label="Chuyên môn" value={d.specialization} />
                              <DetailRow label="Số điện thoại nội bộ" value={d.internalPhone} />
                              <DetailRow
                                label="Đánh giá trung bình"
                                value={
                                  ratingsQuery.data && ratingsQuery.data.ratingCount > 0
                                    ? `${ratingsQuery.data.averageRating?.toFixed(1) ?? "0.0"} / 5 (${ratingsQuery.data.ratingCount} lượt)`
                                    : "Chưa có đánh giá"
                                }
                              />
                            </dl>
                          </section>

                          <section>
                            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Đánh giá từ sinh viên
                            </h3>
                            {ratingsQuery.isPending ? (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Loader2 aria-hidden className="size-3.5 motion-safe:animate-spin" /> Đang tải đánh giá…
                              </div>
                            ) : ratingsQuery.isError ? (
                              <div className="space-y-2">
                                <Notice tone="error">Không tải được danh sách đánh giá.</Notice>
                                <button type="button" onClick={() => void ratingsQuery.refetch()} className={buttonClass.rowQuiet}>
                                  Thử lại
                                </button>
                              </div>
                            ) : !ratingsQuery.data || ratingsQuery.data.items.length === 0 ? (
                              <p className="rounded-xl border border-line bg-surface-low/40 p-4 text-xs text-muted-foreground">
                                Chuyên viên này chưa nhận được đánh giá nào từ sinh viên.
                              </p>
                            ) : (
                              <div className="space-y-2.5">
                                {ratingsQuery.data.items.map((r) => (
                                  <div key={r.ratingId} className="rounded-xl border border-line bg-card p-3.5 text-sm">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex min-w-0 items-center gap-2.5">
                                        <UserAvatar src={r.studentAvatarUrl} name={r.studentName} size="sm" />
                                        <div className="min-w-0">
                                          <p className="truncate font-semibold text-foreground">{r.studentName}</p>
                                          <p className="text-xs text-muted-foreground tabular-nums">
                                            MSSV: {r.studentCode} · {TARGET_LABEL[r.targetType] ?? r.targetType}
                                          </p>
                                        </div>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 tabular-nums">
                                        <Star aria-hidden className="size-3.5 fill-amber-600 text-amber-600" />
                                        {r.stars}/5
                                      </div>
                                    </div>
                                    {r.comment && <p className="mt-2 text-sm text-foreground">{r.comment}</p>}
                                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                                      {r.createdAt ? fullDateTimeFmt.format(parseApiDate(r.createdAt)) : ""}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </section>
                        </>
                      )}

                      {d.role === "STUDENT" && (
                        <section>
                          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Hồ sơ hành chính sinh viên
                          </h3>
                          <dl className="divide-y divide-line rounded-xl border border-line bg-surface-low/40 px-4">
                            <DetailRow label="MSSV" value={d.studentCode} />
                            <DetailRow
                              label="Email trường"
                              value={d.email ? `${d.email}${d.isEmailVerified ? " (Đã xác minh)" : " (Chưa xác minh)"}` : null}
                            />
                            <DetailRow label="Email cá nhân" value={d.personalEmail} />
                            <DetailRow
                              label="Số điện thoại"
                              value={d.phoneNumber ? `${d.phoneNumber}${d.isPhoneVerified ? " (Đã xác minh)" : " (Chưa xác minh)"}` : null}
                            />
                            <DetailRow label="Ngày sinh" value={d.dateOfBirth ? dateFmt.format(parseApiDate(d.dateOfBirth)) : null} />
                            <DetailRow label="Giới tính" value={d.gender ? (GENDER_LABEL[d.gender] ?? d.gender) : null} />
                            <DetailRow label="Trường" value={d.university} />
                            <DetailRow label="Khoa" value={d.faculty} />
                            <DetailRow label="Ngành" value={d.major} />
                            <DetailRow label="Năm nhập học" value={d.admissionYear} />
                            <DetailRow label="Địa chỉ hiện tại" value={d.currentAddress} />
                          </dl>
                          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                            <ShieldCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
                            Vì lý do bảo mật quyền riêng tư, quản trị viên không xem được ghi chú phiên tham vấn hay kết quả khảo sát tâm lý.
                          </p>
                        </section>
                      )}

                      {d.role === "CONTACT" && (
                        <section>
                          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Sinh viên đang liên kết ({d.linkedStudents?.length ?? 0})
                          </h3>
                          {!d.linkedStudents || d.linkedStudents.length === 0 ? (
                            <p className="rounded-xl border border-line bg-surface-low/40 p-4 text-xs text-muted-foreground">
                              Chưa liên kết với sinh viên nào.
                            </p>
                          ) : (
                            <ul className="space-y-2.5">
                              {d.linkedStudents.map((ls) => (
                                <li key={`${ls.studentId}-${ls.priority}`} className="rounded-xl border border-line bg-surface-low/40 p-3.5 text-sm">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="font-semibold">{ls.fullName}</p>
                                      <p className="text-xs text-muted-foreground tabular-nums">
                                        MSSV: {ls.studentCode} · Quan hệ: {ls.relationship || "Người thân"} · Ưu tiên #{ls.priority}
                                      </p>
                                    </div>
                                    <Chip
                                      className={
                                        ls.alertPermission
                                          ? "bg-primary-soft text-accent-foreground"
                                          : "bg-surface-container text-muted-foreground"
                                      }
                                    >
                                      {ls.alertPermission ? "Cho phép cảnh báo" : "Chưa cấp quyền"}
                                    </Chip>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </section>
                      )}
                    </>
                  )
                )}
              </Drawer.Content>

              {/* Footer actions */}
              <div
                data-base-ui-swipe-ignore
                className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-low/50 px-6 py-4"
              >
                {displayIsSelf ? (
                  <Chip>Tài khoản của bạn</Chip>
                ) : (
                  <>
                    {currentStatus !== "PENDING" && (
                      <button
                        type="button"
                        disabled={user === null}
                        onClick={() => user && onResetPassword(user)}
                        className={buttonClass.quiet}
                      >
                        <KeyRound aria-hidden className="size-4" />
                        Đặt lại mật khẩu
                      </button>
                    )}
                    {currentStatus === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          disabled={user === null}
                          onClick={() => user && onAction("activate", user)}
                          className={buttonClass.primary}
                        >
                          Kích hoạt
                        </button>
                        <button
                          type="button"
                          disabled={user === null}
                          onClick={() => user && onAction("reject", user)}
                          className={buttonClass.softDanger}
                        >
                          Từ chối
                        </button>
                      </>
                    ) : currentStatus === "ACTIVE" ? (
                      <button
                        type="button"
                        disabled={user === null}
                        onClick={() => user && onAction("lock", user)}
                        className={buttonClass.softDanger}
                      >
                        Khóa tài khoản
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={user === null}
                        onClick={() => user && onAction("unlock", user)}
                        className={buttonClass.primary}
                      >
                        {currentStatus === "SUSPENDED" ? "Kích hoạt lại" : "Mở khóa tài khoản"}
                      </button>
                    )}
                  </>
                )}
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      )}
    </Drawer.Root>
  )
}
