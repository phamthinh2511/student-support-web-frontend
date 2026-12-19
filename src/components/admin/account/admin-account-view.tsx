"use client"

import { useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { ACCOUNT_QUERY_KEY, accountApi, passwordPolicyError } from "@/lib/api/account"
import { signIn } from "@/lib/api/auth"
import { AvatarUploadCard } from "@/components/common/avatar-upload-card"
import { buttonClass, Card, controlClass, describedBy, Field, Notice, PageHeader } from "@/components/common/ui"
import { SkeletonRows } from "@/components/workspace/panel"
import { selectUser, useAuthStore } from "@/stores"
import type { ApiError } from "@/types"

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

export function AdminAccountView() {
  const sessionUser = useAuthStore(selectUser)
  const me = useQuery({
    enabled: !!sessionUser,
    queryKey: ACCOUNT_QUERY_KEY,
    queryFn: () => accountApi.me(),
  })

  const displayName = me.data?.fullName ?? sessionUser?.displayName ?? "Quản trị viên"
  const avatarUrl = me.data?.avatarUrl ?? sessionUser?.avatarUrl ?? null

  return (
    <div className="space-y-6">
      <PageHeader title="Tài khoản của tôi" />
      <AvatarUploadCard name={displayName} avatarUrl={avatarUrl} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card title="Thông tin tài khoản">
          {me.isPending ? (
            <SkeletonRows rows={3} className="h-10" />
          ) : me.isError ? (
            <Notice tone="error">{(me.error as unknown as ApiError).message}</Notice>
          ) : (
            <dl className="divide-y divide-line text-sm">
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Tên hiển thị</dt>
                <dd className="font-medium" translate="no">{me.data.fullName ?? "Quản trị viên"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Tên đăng nhập</dt>
                <dd className="font-medium tabular-nums" translate="no">{me.data.username}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Vai trò</dt>
                <dd className="font-medium">Quản trị viên</dd>
              </div>
            </dl>
          )}
        </Card>
        <AdminChangePasswordCard username={me.data?.username ?? sessionUser?.username ?? null} />
      </div>
    </div>
  )
}

function AdminChangePasswordCard({ username }: { username: string | null }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<PwErrors>({})
  const [done, setDone] = useState<string | null>(null)

  const change = useMutation<void, ApiError, typeof EMPTY>({
    mutationFn: async (v) => {
      await accountApi.changePassword(v)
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
    <Field id={`admin-${key}`} label={label} error={errors[key]} hint={hint}>
      <input
        {...describedBy(`admin-${key}`, errors[key], hint)}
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
