"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { Star } from "lucide-react"
import { useState } from "react"
import { ACCOUNT_QUERY_KEY, accountApi, passwordPolicyError } from "@/lib/api/account"
import { signIn } from "@/lib/api/auth"
import { MY_RATINGS_QUERY_KEY, ratingsApi } from "@/lib/api/ratings"
import { fullDateTimeFmt, parseApiDate } from "@/lib/format"
import type { ApiError } from "@/types"
import { AvatarUploadCard } from "@/components/common/avatar-upload-card"
import { UserAvatar } from "@/components/common/user-avatar"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

type PwField = "currentPassword" | "newPassword" | "confirmNewPassword"
type PwErrors = Partial<Record<PwField, string>>

const EMPTY = { currentPassword: "", newPassword: "", confirmNewPassword: "" }

function validate(v: typeof EMPTY): PwErrors {
  const e: PwErrors = {}
  if (!v.currentPassword) e.currentPassword = "Nhập mật khẩu hiện tại."
  const policy = passwordPolicyError(v.newPassword)
  if (!v.newPassword) e.newPassword = "Nhập mật khẩu mới."
  else if (policy) e.newPassword = policy
  else if (v.newPassword === v.currentPassword) e.newPassword = "Mật khẩu mới phải khác mật khẩu hiện tại."
  if (v.confirmNewPassword !== v.newPassword) e.confirmNewPassword = "Xác nhận mật khẩu mới không khớp."
  return e
}

export function AccountView() {
  const ready = useCounselorReady()
  const me = useQuery({ enabled: ready, queryKey: ACCOUNT_QUERY_KEY, queryFn: () => accountApi.me() })
  const ratings = useQuery({ enabled: ready, queryKey: MY_RATINGS_QUERY_KEY, queryFn: () => ratingsApi.myCounselorRatings() })

  const displayName = me.data?.fullName ?? "Chuyên viên"
  const TARGET_LABEL: Record<string, string> = {
    APPOINTMENT: "Lịch hẹn tham vấn",
    SUPPORT_REQUEST: "Yêu cầu hỗ trợ",
    SOS: "Sự kiện SOS",
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tài khoản của tôi" />
      <AvatarUploadCard name={displayName} avatarUrl={me.data?.avatarUrl} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card title="Thông tin tài khoản">
          {me.isPending ? (
            <SkeletonRows rows={4} className="h-10" />
          ) : me.isError ? (
            <Notice tone="error">{(me.error as unknown as ApiError).message}</Notice>
          ) : (
            <>
              <dl className="divide-y divide-line text-sm">
                <InfoRow label="Họ và tên" value={me.data.fullName} />
                <InfoRow label="Tên đăng nhập" value={me.data.username} mono />
                <InfoRow label="Chuyên môn" value={me.data.specialization} />
                <InfoRow label="Số nội bộ" value={me.data.internalPhone} mono />
              </dl>
              <p className="pt-3 text-xs text-muted-foreground">Cần sửa thông tin này? Liên hệ quản trị viên hệ thống.</p>
            </>
          )}
        </Card>
        <ChangePasswordCard username={me.data?.username ?? null} />
      </div>

      <Card title="Đánh giá từ sinh viên">
        {ratings.isPending ? (
          <SkeletonRows rows={2} className="h-16" />
        ) : ratings.isError ? (
          <Notice tone="error">Không tải được danh sách đánh giá.</Notice>
        ) : !ratings.data || ratings.data.ratingCount === 0 ? (
          <p className="text-sm text-muted-foreground">Bạn chưa nhận được đánh giá nào từ sinh viên.</p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-6 rounded-xl bg-surface-low/60 p-4">
              <div>
                <p className="text-3xl font-bold text-foreground tabular-nums">
                  {ratings.data.averageRating?.toFixed(1) ?? "0.0"}
                  <span className="text-base font-medium text-muted-foreground"> / 5</span>
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {ratings.data.ratingCount} lượt đánh giá
                </p>
              </div>
              <div className="flex-1 space-y-1.5 min-w-48">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = ratings.data.distribution[String(star)] ?? 0
                  const pct = ratings.data.ratingCount > 0 ? Math.round((count / ratings.data.ratingCount) * 100) : 0
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-medium tabular-nums">{star} ★</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container">
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right text-muted-foreground tabular-nums">{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="divide-y divide-line">
              {ratings.data.items.map((item) => (
                <div key={item.ratingId} className="py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={item.studentAvatarUrl} name={item.studentName} size="sm" />
                      <div>
                        <p className="text-sm font-semibold">{item.studentName}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          MSSV: {item.studentCode} · {TARGET_LABEL[item.targetType] ?? item.targetType} ·{" "}
                          {item.createdAt ? fullDateTimeFmt.format(parseApiDate(item.createdAt)) : ""}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                      <Star className="size-3.5 fill-amber-400 text-amber-400" />
                      {item.stars}/5
                    </span>
                  </div>
                  {item.comment && <p className="mt-2 text-sm text-foreground">{item.comment}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "font-medium tabular-nums" : "font-medium"} translate="no">
        {value || <span className="font-normal text-muted-foreground">Chưa cập nhật</span>}
      </dd>
    </div>
  )
}

function ChangePasswordCard({ username }: { username: string | null }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<PwErrors>({})
  const [done, setDone] = useState<string | null>(null)

  const change = useMutation<void, ApiError, typeof EMPTY>({
    mutationFn: async (v) => {
      await accountApi.changePassword(v)
      // BE thu hồi mọi refresh token (kể cả phiên này): đăng nhập lại ngay bằng mật khẩu mới để không bị văng ra.
      if (username) await signIn({ username, password: v.newPassword }).catch(() => undefined)
    },
    onSuccess: () => {
      setValues(EMPTY)
      setDone("Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.")
    },
    onError: (err) => {
      if (err.details?.backendCode === 2008) setErrors({ currentPassword: err.message })
      else if (err.fieldErrors) setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])))
    },
  })

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setDone(null)
    change.reset()
    const next = validate(values)
    setErrors(next)
    if (Object.keys(next).length === 0) change.mutate(values)
  }

  const field = (key: PwField, label: string, autoComplete: string, hint?: string) => (
    <Field id={key} label={label} error={errors[key]} hint={hint}>
      <input
        {...describedBy(key, errors[key], hint)}
        type="password"
        autoComplete={autoComplete}
        value={values[key]}
        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
        className={controlClass}
      />
    </Field>
  )

  const showGeneralError = change.error && change.error.details?.backendCode !== 2008 && !change.error.fieldErrors

  return (
    <Card title="Đổi mật khẩu">
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {field("currentPassword", "Mật khẩu hiện tại", "current-password")}
        {field("newPassword", "Mật khẩu mới", "new-password", "8–72 ký tự, có chữ hoa, chữ thường và chữ số.")}
        {field("confirmNewPassword", "Nhập lại mật khẩu mới", "new-password")}
        <div aria-live="polite" className="empty:hidden">
          {showGeneralError ? <Notice tone="error">{change.error.message}</Notice> : done && <Notice tone="success">{done}</Notice>}
        </div>
        <button type="submit" disabled={change.isPending} className={buttonClass.primary}>
          {change.isPending ? "Đang đổi mật khẩu…" : "Đổi mật khẩu"}
        </button>
      </form>
    </Card>
  )
}
