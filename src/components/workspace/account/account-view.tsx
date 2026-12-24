"use client"

import { useRouter } from "next/navigation"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Check, Eye, EyeOff, Star } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { ACCOUNT_QUERY_KEY, accountApi, passwordPolicyError } from "@/lib/api/account"
import { signIn } from "@/lib/api/auth"
import { renewSession } from "@/lib/api/http"
import { MY_RATINGS_QUERY_KEY, ratingsApi } from "@/lib/api/ratings"
import { fullDateTimeFmt, parseApiDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ApiError } from "@/types"
import { AvatarUploadCard } from "@/components/common/avatar-upload-card"
import { UserAvatar } from "@/components/common/user-avatar"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { SkeletonRows } from "../panel"
import { useCounselorReady } from "../workspace-providers"

type PwField = "currentPassword" | "newPassword" | "confirmNewPassword"
type PwErrors = Partial<Record<PwField, string>>
const PW_FIELDS: PwField[] = ["currentPassword", "newPassword", "confirmNewPassword"]

const EMPTY = { currentPassword: "", newPassword: "", confirmNewPassword: "" }
const PAGE_SIZE = 10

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
  const [starFilter, setStarFilter] = useState<number | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const displayName = me.data?.fullName ?? "Chuyên viên"
  const TARGET_LABEL: Record<string, string> = {
    APPOINTMENT: "Lịch hẹn tham vấn",
    SUPPORT_REQUEST: "Yêu cầu hỗ trợ",
    SOS: "Sự kiện SOS",
  }

  const filteredRatings = useMemo(() => {
    const items = ratings.data?.items ?? []
    if (starFilter === null) return items
    return items.filter((item) => item.stars === starFilter)
  }, [ratings.data, starFilter])

  const shownRatings = useMemo(
    () => filteredRatings.slice(0, visibleCount),
    [filteredRatings, visibleCount],
  )

  const toggleStarFilter = (star: number) => {
    setStarFilter((prev) => (prev === star ? null : star))
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Tài khoản của tôi" />
      <AvatarUploadCard name={displayName} avatarUrl={me.data?.avatarUrl} loading={me.isPending} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card title="Thông tin tài khoản">
          {me.isPending ? (
            <SkeletonRows rows={4} className="h-10" />
          ) : me.isError ? (
            <div className="space-y-3">
              <Notice tone="error">{(me.error as unknown as ApiError)?.message ?? "Không tải được thông tin tài khoản."}</Notice>
              <button type="button" onClick={() => void me.refetch()} className={buttonClass.quiet}>
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <dl className="divide-y divide-line text-sm">
                <InfoRow label="Họ và tên" value={me.data.fullName} noTranslate />
                <InfoRow label="Tên đăng nhập" value={me.data.username} mono noTranslate />
                <InfoRow label="Chuyên môn" value={me.data.specialization} />
                <InfoRow label="Số nội bộ" value={me.data.internalPhone} mono noTranslate />
              </dl>
              <p className="pt-3 text-xs text-muted-foreground">
                Cần sửa thông tin này? Liên hệ Quản trị viên hệ thống qua email hoặc bộ phận hỗ trợ nội bộ của đơn vị.
              </p>
            </>
          )}
        </Card>
        <ChangePasswordCard username={me.data?.username ?? null} />
      </div>

      <Card title="Đánh giá từ sinh viên">
        {ratings.isPending ? (
          <SkeletonRows rows={2} className="h-16" />
        ) : ratings.isError ? (
          <div className="space-y-3">
            <Notice tone="error">
              {(ratings.error as unknown as ApiError)?.message ?? "Không tải được danh sách đánh giá."}
            </Notice>
            <button type="button" onClick={() => void ratings.refetch()} className={buttonClass.quiet}>
              Thử lại
            </button>
          </div>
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
                  <Star aria-hidden className="size-3.5 fill-amber-600 text-amber-600" />
                  {ratings.data.ratingCount} lượt đánh giá
                </p>
              </div>
              <div className="min-w-48 flex-1 space-y-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = ratings.data.distribution[String(star)] ?? 0
                  const pct = ratings.data.ratingCount > 0 ? Math.round((count / ratings.data.ratingCount) * 100) : 0
                  const active = starFilter === star
                  return (
                    <button
                      key={star}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleStarFilter(star)}
                      className={cn(
                        "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-xs transition-colors",
                        active ? "bg-amber-100/80 ring-1 ring-amber-300" : "hover:bg-card/80",
                      )}
                    >
                      <span className="w-8 text-left font-medium tabular-nums">
                        {star} <span aria-hidden>★</span>
                        <span className="sr-only">sao</span>
                      </span>
                      <div
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${star} sao`}
                        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container"
                      >
                        <div className="h-full rounded-full bg-amber-600" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right text-muted-foreground tabular-nums">{count}</span>
                      <span className="sr-only">{`${star} sao: ${count} lượt (${pct}%)`}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {starFilter !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Đang lọc đánh giá <b className="text-foreground">{starFilter} sao</b> ({filteredRatings.length} lượt)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStarFilter(null)
                    setVisibleCount(PAGE_SIZE)
                  }}
                  className={buttonClass.rowQuiet}
                >
                  Hiện tất cả
                </button>
              </div>
            )}

            {filteredRatings.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Chưa có đánh giá {starFilter} sao nào.
              </p>
            ) : (
              <>
                <div className="divide-y divide-line">
                  {shownRatings.map((item) => (
                    <div key={item.ratingId} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar src={item.studentAvatarUrl} name={item.studentName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold" translate="no">
                              {item.studentName}
                            </p>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              MSSV: <span translate="no">{item.studentCode}</span> · {TARGET_LABEL[item.targetType] ?? item.targetType} ·{" "}
                              {item.createdAt ? fullDateTimeFmt.format(parseApiDate(item.createdAt)) : ""}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 tabular-nums">
                          <Star aria-hidden className="size-3.5 fill-amber-600 text-amber-600" />
                          {item.stars}/5
                        </span>
                      </div>
                      {item.comment && <p className="mt-2 text-sm text-foreground">{item.comment}</p>}
                    </div>
                  ))}
                </div>

                {visibleCount < filteredRatings.length && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className={buttonClass.quiet}
                    >
                      Xem thêm đánh giá ({filteredRatings.length - visibleCount} còn lại)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}

function InfoRow({
  label,
  value,
  mono,
  noTranslate,
}: {
  label: string
  value: string | null | undefined
  mono?: boolean
  noTranslate?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd
        className={cn("min-w-0 break-words text-right font-medium", mono && "font-mono tabular-nums")}
        translate={noTranslate ? "no" : undefined}
      >
        {value || <span className="font-normal text-muted-foreground">Chưa cập nhật</span>}
      </dd>
    </div>
  )
}

function ChangePasswordCard({ username }: { username: string | null }) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<PwErrors>({})
  const [visible, setVisible] = useState<Record<PwField, boolean>>({
    currentPassword: false,
    newPassword: false,
    confirmNewPassword: false,
  })
  const [notice, setNotice] = useState<{ tone: "success" | "info"; text: string } | null>(null)
  const [reauthFailed, setReauthFailed] = useState(false)

  const change = useMutation<{ reauthFailed: boolean }, ApiError, typeof EMPTY>({
    mutationFn: async (v) => {
      await accountApi.changePassword(v)
      // BE thu hồi mọi refresh token (kể cả phiên này): đăng nhập lại ngay bằng mật khẩu mới.
      if (!username) return { reauthFailed: true }
      try {
        await renewSession(() => signIn({ username, password: v.newPassword }))
        return { reauthFailed: false }
      } catch {
        return { reauthFailed: true }
      }
    },
    onSuccess: ({ reauthFailed: failed }) => {
      setValues(EMPTY)
      if (failed) {
        setReauthFailed(true)
        setNotice({
          tone: "info",
          text: "Đã đổi mật khẩu nhưng không thể làm mới phiên tự động. Vui lòng đăng nhập lại bằng mật khẩu mới.",
        })
      } else {
        setReauthFailed(false)
        setNotice({
          tone: "success",
          text: "Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.",
        })
      }
    },
    onError: (err) => {
      if (err.details?.backendCode === 2008) {
        setErrors({ currentPassword: err.message })
        formRef.current?.querySelector<HTMLElement>("#currentPassword")?.focus()
      } else if (err.fieldErrors) {
        const next = Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])) as PwErrors
        setErrors(next)
        const first = PW_FIELDS.find((k) => next[k])
        if (first) formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      }
    },
  })

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!username) return
    setNotice(null)
    setReauthFailed(false)
    change.reset()
    const next = validate(values)
    setErrors(next)
    const first = PW_FIELDS.find((k) => next[k])
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    change.mutate(values)
  }

  const pwRules = [
    { ok: values.newPassword.length >= 8 && values.newPassword.length <= 72, label: "8–72 ký tự" },
    { ok: /[A-Z]/.test(values.newPassword), label: "Ít nhất 1 chữ hoa" },
    { ok: /[a-z]/.test(values.newPassword), label: "Ít nhất 1 chữ thường" },
    { ok: /\d/.test(values.newPassword), label: "Ít nhất 1 chữ số" },
  ]

  const field = (key: PwField, label: string, autoComplete: string) => {
    const isShown = visible[key]
    return (
      <Field id={key} label={label} error={errors[key]}>
        <div className="relative">
          <input
            {...describedBy(key, errors[key])}
            type={isShown ? "text" : "password"}
            autoComplete={autoComplete}
            value={values[key]}
            onChange={(e) => {
              const nextVal = e.target.value
              setValues((v) => ({ ...v, [key]: nextVal }))
              setErrors((prev) => {
                if (!prev[key]) return prev
                const copy = { ...prev }
                delete copy[key]
                return copy
              })
            }}
            className={cn(controlClass, "pr-11")}
          />
          <button
            type="button"
            aria-pressed={isShown}
            aria-label={isShown ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
            onClick={() => setVisible((prev) => ({ ...prev, [key]: !prev[key] }))}
            className="absolute top-1 right-1 inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground"
          >
            {isShown ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          </button>
        </div>
      </Field>
    )
  }

  const showGeneralError = change.error && change.error.details?.backendCode !== 2008 && !change.error.fieldErrors

  return (
    <Card title="Đổi mật khẩu">
      <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-4">
        {field("currentPassword", "Mật khẩu hiện tại", "current-password")}
        {field("newPassword", "Mật khẩu mới", "new-password")}
        <ul className="grid grid-cols-2 gap-1.5 text-xs" aria-label="Điều kiện mật khẩu mới">
          {pwRules.map((rule) => (
            <li
              key={rule.label}
              className={cn("inline-flex items-center gap-1.5", rule.ok ? "font-medium text-primary" : "text-muted-foreground")}
            >
              <Check aria-hidden className={cn("size-3.5", rule.ok ? "opacity-100" : "opacity-35")} />
              {rule.label}
            </li>
          ))}
        </ul>
        {field("confirmNewPassword", "Nhập lại mật khẩu mới", "new-password")}
        <div aria-live="polite" className="space-y-2 empty:hidden">
          {showGeneralError ? (
            <Notice tone="error">{change.error.message}</Notice>
          ) : (
            notice && <Notice tone={notice.tone}>{notice.text}</Notice>
          )}
          {reauthFailed && (
            <button type="button" onClick={() => router.push("/login")} className={buttonClass.quiet}>
              Đăng nhập lại
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={!username || change.isPending}
          aria-busy={change.isPending || undefined}
          className={buttonClass.primary}
        >
          {change.isPending ? "Đang đổi mật khẩu…" : "Đổi mật khẩu"}
        </button>
      </form>
    </Card>
  )
}
