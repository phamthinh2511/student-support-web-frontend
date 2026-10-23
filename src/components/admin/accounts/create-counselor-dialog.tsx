"use client"

import { useMutation } from "@tanstack/react-query"
import { useEffect, useId, useRef, useState } from "react"
import { adminUsersApi, type CreatedAccount } from "@/lib/api/admin-users"
import type { ApiError } from "@/types"
import { buttonClass, controlClass, describedBy, Field, Notice } from "@/components/common/ui"

type Errors = Partial<Record<"username" | "fullName" | "internalPhone", string>>

export function CreateCounselorDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (created: CreatedAccount) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const titleId = useId()
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      formRef.current?.reset()
      setErrors({})
      setFormError(null)
      el.showModal()
    }
    if (!open && el.open) el.close()
  }, [open])

  const create = useMutation({
    mutationFn: adminUsersApi.createCounselor,
    onSuccess: onCreated,
    onError: (err: ApiError) => {
      const next: Errors = {}
      for (const [k, v] of Object.entries(err.fieldErrors ?? {})) next[k as keyof Errors] = v[0]
      setErrors(next)
      setFormError(err.message)
      focusFirst(next)
    },
  })

  function focusFirst(errs: Errors) {
    const first = (["username", "fullName", "internalPhone"] as const).find((k) => errs[k])
    if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const req = {
      username: String(data.get("username") ?? "").trim(),
      fullName: String(data.get("fullName") ?? "").trim(),
      specialization: String(data.get("specialization") ?? "").trim() || null,
      internalPhone: String(data.get("internalPhone") ?? "").replace(/\s/g, "") || null,
    }
    const next: Errors = {}
    if (!req.username) next.username = "Nhập tên đăng nhập, vd cv104."
    if (!req.fullName) next.fullName = "Nhập họ tên chuyên viên."
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return focusFirst(next)
    create.mutate(req)
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] overscroll-contain rounded-2xl bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-4 p-6">
        <div>
          <h2 id={titleId} className="text-lg font-semibold">
            Tạo tài khoản chuyên viên
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Tài khoản được kích hoạt ngay. Chỉ tạo theo phân công đã được đơn vị phê duyệt.</p>
        </div>

        <div aria-live="polite">{formError && <Notice tone="error">{formError}</Notice>}</div>

        <Field id="new-username" label="Tên đăng nhập" error={errors.username} hint="Chữ thường không dấu, số, dấu chấm hoặc gạch.">
          <input
            {...describedBy("new-username", errors.username, "hint")}
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="vd: cv104…"
            className={controlClass}
          />
        </Field>
        <Field id="new-fullname" label="Họ tên" error={errors.fullName}>
          <input {...describedBy("new-fullname", errors.fullName)} name="fullName" autoComplete="off" placeholder="vd: Phan Thu Hà…" className={controlClass} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="new-specialization" label="Chuyên môn (không bắt buộc)">
            <input id="new-specialization" name="specialization" autoComplete="off" placeholder="vd: Tham vấn học đường…" className={controlClass} />
          </Field>
          <Field id="new-phone" label="Số nội bộ (không bắt buộc)" error={errors.internalPhone}>
            <input
              {...describedBy("new-phone", errors.internalPhone)}
              name="internalPhone"
              type="tel"
              inputMode="numeric"
              autoComplete="off"
              placeholder="vd: 0900000104…"
              className={controlClass}
            />
          </Field>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={buttonClass.quiet}>
            Hủy
          </button>
          <button type="submit" disabled={create.isPending} className={buttonClass.primary}>
            {create.isPending ? "Đang tạo…" : "Tạo tài khoản"}
          </button>
        </div>
      </form>
    </dialog>
  )
}
