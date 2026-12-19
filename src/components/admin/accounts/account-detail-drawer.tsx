"use client"

import { useQuery } from "@tanstack/react-query"
import { KeyRound, Loader2, ShieldCheck, Star, X } from "lucide-react"
import { useEffect } from "react"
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

  useEffect(() => {
    if (!user) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [user, onClose])

  if (!user) return null
  const d = detailQuery.data

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[1px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết tài khoản ${user.username}`}
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-card shadow-float">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <UserAvatar src={d?.avatarUrl ?? user.avatarUrl} name={d?.fullName ?? user.fullName} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-foreground">{d?.fullName ?? user.fullName}</h2>
              <p className="text-xs text-muted-foreground tabular-nums" translate="no">
                {user.username} · ID #{user.userId}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Chip>{USER_ROLE_LABEL[user.role]}</Chip>
                <Chip className={STATUS_TONE[user.status]}>{USER_STATUS_LABEL[user.status]}</Chip>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết tài khoản"
            className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-low hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {detailQuery.isPending ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Đang tải thông tin chi tiết…
            </div>
          ) : detailQuery.isError ? (
            <Notice tone="error">{(detailQuery.error as unknown as ApiError)?.message || "Không tải được chi tiết tài khoản."}</Notice>
          ) : d && (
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
                        <Loader2 className="size-3.5 animate-spin" /> Đang tải đánh giá…
                      </div>
                    ) : ratingsQuery.isError ? (
                      <Notice tone="error">Không tải được danh sách đánh giá.</Notice>
                    ) : !ratingsQuery.data || ratingsQuery.data.items.length === 0 ? (
                      <p className="rounded-xl border border-line bg-surface-low/40 p-4 text-xs text-muted-foreground">
                        Chuyên viên này chưa nhận được đánh giá nào từ sinh viên.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {ratingsQuery.data.items.map((r) => (
                          <div key={r.ratingId} className="rounded-xl border border-line bg-card p-3.5 text-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar src={r.studentAvatarUrl} name={r.studentName} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-foreground">{r.studentName}</p>
                                  <p className="text-xs text-muted-foreground tabular-nums">
                                    MSSV: {r.studentCode} · {TARGET_LABEL[r.targetType] ?? r.targetType}
                                  </p>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                                <Star className="size-3.5 fill-amber-400 text-amber-400" />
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
                    <DetailRow label="Email trường" value={d.email ? `${d.email}${d.isEmailVerified ? " (Đã xác minh)" : " (Chưa xác minh)"}` : null} />
                    <DetailRow label="Email cá nhân" value={d.personalEmail} />
                    <DetailRow label="Số điện thoại" value={d.phoneNumber ? `${d.phoneNumber}${d.isPhoneVerified ? " (Đã xác minh)" : " (Chưa xác minh)"}` : null} />
                    <DetailRow label="Ngày sinh" value={d.dateOfBirth ? dateFmt.format(parseApiDate(d.dateOfBirth)) : null} />
                    <DetailRow label="Giới tính" value={d.gender} />
                    <DetailRow label="Trường" value={d.university} />
                    <DetailRow label="Khoa" value={d.faculty} />
                    <DetailRow label="Ngành" value={d.major} />
                    <DetailRow label="Năm nhập học" value={d.admissionYear} />
                    <DetailRow label="Địa chỉ hiện tại" value={d.currentAddress} />
                  </dl>
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    Vì lý do bảo mật (BR-11), quản trị viên không xem được ghi chú phiên tham vấn hay kết quả khảo sát tâm lý.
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
                            <Chip className={ls.alertPermission ? "bg-primary-soft text-accent-foreground" : "bg-surface-container text-muted-foreground"}>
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
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-low/50 px-6 py-4">
          {isSelf ? (
            <Chip>Tài khoản của bạn</Chip>
          ) : (
            <>
              <button type="button" onClick={() => onResetPassword(user)} className={buttonClass.quiet}>
                <KeyRound className="size-4" />
                Đặt lại mật khẩu
              </button>
              {user.status === "PENDING" ? (
                <>
                  <button type="button" onClick={() => onAction("activate", user)} className={buttonClass.primary}>
                    Kích hoạt
                  </button>
                  <button type="button" onClick={() => onAction("reject", user)} className={buttonClass.danger}>
                    Từ chối
                  </button>
                </>
              ) : user.status === "ACTIVE" ? (
                <button type="button" onClick={() => onAction("lock", user)} className={buttonClass.danger}>
                  Khóa tài khoản
                </button>
              ) : (
                <button type="button" onClick={() => onAction("unlock", user)} className={buttonClass.primary}>
                  Mở khóa tài khoản
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
