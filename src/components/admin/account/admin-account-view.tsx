"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Bell, BellOff, Check, Eye, EyeOff } from "lucide-react"
import { ACCOUNT_QUERY_KEY, accountApi, passwordPolicyError } from "@/lib/api/account"
import { signIn } from "@/lib/api/auth"
import { renewSession } from "@/lib/api/http"
import { enableWebPush } from "@/lib/push/web-push"
import { cn } from "@/lib/utils"
import { AvatarUploadCard } from "@/components/common/avatar-upload-card"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader, PendingLabel } from "@/components/common/ui"
import { SkeletonRows } from "@/components/workspace/panel"
import { selectUser, useAuthStore } from "@/stores"
import type { ApiError } from "@/types"
import { useAdminReady } from "../admin-providers"

type PwField = "currentPassword" | "newPassword" | "confirmNewPassword"
type PwErrors = Partial<Record<PwField, string>>
const PW_FIELDS: PwField[] = ["currentPassword", "newPassword", "confirmNewPassword"]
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

export function AdminAccountView() {
  const ready = useAdminReady()
  const sessionUser = useAuthStore(selectUser)
  const me = useQuery({
    enabled: ready,
    queryKey: ACCOUNT_QUERY_KEY,
    queryFn: () => accountApi.me(),
  })

  const displayName = me.data?.fullName ?? sessionUser?.displayName ?? "Quản trị viên"
  const avatarUrl = me.data?.avatarUrl ?? sessionUser?.avatarUrl ?? null

  return (
    <div className="space-y-6">
      <PageHeader title="Tài khoản của tôi" />
      <AvatarUploadCard name={displayName} avatarUrl={avatarUrl} loading={me.isPending} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Thông tin tài khoản">
            {me.isPending ? (
              <SkeletonRows rows={3} className="h-10" />
            ) : me.isError ? (
              <div className="space-y-3">
                <Notice tone="error">{(me.error as unknown as ApiError)?.message ?? "Không tải được thông tin tài khoản."}</Notice>
                <button type="button" onClick={() => void me.refetch()} className={buttonClass.quiet}>
                  Thử lại
                </button>
              </div>
            ) : (
              <dl className="divide-y divide-line text-sm">
                <div className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">Tên hiển thị</dt>
                  <dd className="min-w-0 break-words text-right font-medium" translate="no">
                    {me.data.fullName ?? "Quản trị viên"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">Tên đăng nhập</dt>
                  <dd className="min-w-0 break-words text-right font-mono font-medium tabular-nums" translate="no">
                    {me.data.username}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-muted-foreground">Vai trò</dt>
                  <dd className="text-right font-medium">Quản trị viên</dd>
                </div>
              </dl>
            )}
          </Card>

          <WebPushStatusCard />
        </div>

        <AdminChangePasswordCard username={me.data?.username ?? sessionUser?.username ?? null} />
      </div>
    </div>
  )
}

function WebPushStatusCard() {
  const [perm, setPerm] = useState<"loading" | "unsupported" | NotificationPermission>("loading")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPerm("unsupported")
      return
    }
    setPerm(Notification.permission)
  }, [])

  async function handleEnable() {
    setBusy(true)
    try {
      await enableWebPush()
    } finally {
      if (typeof window !== "undefined" && "Notification" in window) {
        setPerm(Notification.permission)
      }
      setBusy(false)
    }
  }

  return (
    <Card title="Cảnh báo SOS quá hạn (Web Push)">
      {perm === "loading" ? (
        <div className="h-12 rounded-lg bg-surface-low motion-safe:animate-pulse" />
      ) : perm === "unsupported" ? (
        <div className="flex items-start gap-2.5 text-sm text-muted-foreground">
          <BellOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>Trình duyệt hiện tại không hỗ trợ thông báo đẩy Web Push.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 text-sm">
            {perm === "granted" ? (
              <Bell aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
            ) : (
              <BellOff aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
            )}
            <p className="text-foreground">
              {perm === "granted"
                ? "Thông báo trình duyệt đang bật. Bạn sẽ nhận cảnh báo khi có sự kiện SOS quá hạn mà ca trực chưa có đầu mối giám sát."
                : perm === "denied"
                  ? "Thông báo đang bị trình duyệt chặn. Hãy mở cài đặt quyền của trang web trong trình duyệt để cho phép thông báo."
                  : "Thông báo chưa được bật trên thiết bị này."}
            </p>
          </div>
          {perm !== "denied" && (
            <button
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => void handleEnable()}
              className={buttonClass.quiet}
            >
              <PendingLabel
                pending={busy}
                idle={perm === "granted" ? "Kiểm tra lại kết nối" : "Bật thông báo"}
                busy="Đang kiểm tra…"
              />
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

function AdminChangePasswordCard({ username }: { username: string | null }) {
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
        formRef.current?.querySelector<HTMLElement>("#admin-currentPassword")?.focus()
      } else if (err.fieldErrors) {
        const next: PwErrors = {}
        for (const [k, v] of Object.entries(err.fieldErrors)) {
          if ((PW_FIELDS as readonly string[]).includes(k) && v[0]) next[k as PwField] = v[0]
        }
        setErrors(next)
        const first = PW_FIELDS.find((k) => next[k])
        if (first) formRef.current?.querySelector<HTMLElement>(`#admin-${first}`)?.focus()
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
      formRef.current?.querySelector<HTMLElement>(`#admin-${first}`)?.focus()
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
      <Field id={`admin-${key}`} label={label} error={errors[key]}>
        <div className="relative">
          <input
            {...describedBy(`admin-${key}`, errors[key])}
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

  const hasMatchedFieldError =
    change.error?.details?.backendCode === 2008 ||
    Boolean(change.error?.fieldErrors && Object.keys(change.error.fieldErrors).some((k) => (PW_FIELDS as readonly string[]).includes(k)))
  const showGeneralError = Boolean(change.error && !hasMatchedFieldError)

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
            <Notice tone="error">{change.error?.message}</Notice>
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
          <PendingLabel pending={change.isPending} idle="Đổi mật khẩu" busy="Đang đổi mật khẩu…" />
        </button>
      </form>
    </Card>
  )
}
