"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { ACCOUNT_QUERY_KEY, accountApi, passwordPolicyError } from "@/lib/api/account"
import { signIn } from "@/lib/api/auth"
import type { ApiError } from "@/types"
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

  return (
    <>
      <PageHeader title="Tài khoản của tôi" />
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
    </>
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
