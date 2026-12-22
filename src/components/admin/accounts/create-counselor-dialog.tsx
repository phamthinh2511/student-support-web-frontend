"use client"

import { useMutation } from "@tanstack/react-query"
import { X } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { adminUsersApi, type CreatedAccount } from "@/lib/api/admin-users"
import type { ApiError } from "@/types"
import { buttonClass, controlClass, describedBy, Field, Notice, PendingLabel, selectClass } from "@/components/common/ui"

type Errors = Partial<Record<"username" | "fullName" | "customSpec" | "internalPhone", string>>

export const STANDARD_SPECIALIZATIONS = [
  "Tham vấn học đường & Stress thi cử",
  "Can thiệp khủng hoảng & Cảm xúc",
  "Tham vấn gia đình & Mối quan hệ",
  "Tâm lý lâm sàng, Trầm cảm & Lo âu",
  "Định hướng cá nhân & Kỹ năng sống",
] as const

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
  const [specMode, setSpecMode] = useState<string>("")
  const [customSpec, setCustomSpec] = useState<string>("")

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      formRef.current?.reset()
      setErrors({})
      setFormError(null)
      setSpecMode("")
      setCustomSpec("")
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
    const first = (["username", "fullName", "customSpec", "internalPhone"] as const).find((k) => errs[k])
    if (first === "customSpec") {
      formRef.current?.querySelector<HTMLInputElement>("#custom-specialization")?.focus()
    } else if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const username = String(data.get("username") ?? "").trim()
    const fullName = String(data.get("fullName") ?? "").trim()

    let specialization: string | null = null
    if (specMode === "OTHER") {
      specialization = customSpec.trim() || null
    } else if (specMode) {
      specialization = specMode
    }

    const rawPhone = String(data.get("internalPhone") ?? "").trim()
    const sanitizedPhone = rawPhone.replace(/[\s.\-()]/g, "") || null

    const req = {
      username,
      fullName,
      specialization,
      internalPhone: sanitizedPhone,
    }

    const next: Errors = {}
    if (!req.username) next.username = "Nhập tên đăng nhập, vd cv104."
    if (!req.fullName) next.fullName = "Nhập họ tên chuyên viên."
    if (specMode === "OTHER" && !customSpec.trim()) {
      next.customSpec = "Vui lòng nhập chuyên môn cụ thể hoặc chọn nhóm có sẵn."
    }
    if (sanitizedPhone && !/^\+?[0-9]{3,15}$/.test(sanitizedPhone)) {
      next.internalPhone = "Số máy nhánh / số điện thoại gồm 3 đến 15 chữ số."
    }
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) return focusFirst(next)
    create.mutate(req)
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (create.isPending) e.preventDefault()
      }}
      onClose={() => {
        if (!create.isPending) onClose()
      }}
      onClick={(e) => {
        if (!create.isPending && e.target === e.currentTarget) onClose()
      }}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] overscroll-contain rounded-xl border border-line bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              Tạo tài khoản chuyên viên
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tài khoản được kích hoạt ngay. Chỉ tạo theo phân công đã được đơn vị phê duyệt.
            </p>
          </div>
          <button
            type="button"
            disabled={create.isPending}
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-input bg-card text-muted-foreground transition-colors hover:bg-surface-low hover:text-foreground disabled:opacity-60"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>

        <div aria-live="polite" className="empty:hidden">
          {formError && <Notice tone="error">{formError}</Notice>}
        </div>

        <Field id="new-username" label="Tên đăng nhập" error={errors.username} hint="Chữ thường không dấu, số, dấu chấm hoặc gạch.">
          <input
            {...describedBy("new-username", errors.username, "Chữ thường không dấu, số, dấu chấm hoặc gạch.")}
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="vd: cv104…"
            className={controlClass}
          />
        </Field>
        <Field id="new-fullname" label="Họ tên" error={errors.fullName}>
          <input
            {...describedBy("new-fullname", errors.fullName)}
            name="fullName"
            autoComplete="off"
            placeholder="vd: Phan Thu Hà…"
            className={controlClass}
          />
        </Field>

        <Field
          id="new-specialization"
          label="Lĩnh vực chuyên môn (không bắt buộc)"
          hint="Chọn nhóm chuyên môn chuẩn để hệ thống gợi ý và phân loại ca."
        >
          <select
            id="new-specialization"
            value={specMode}
            onChange={(e) => {
              setSpecMode(e.target.value)
              if (errors.customSpec) {
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next.customSpec
                  return next
                })
              }
            }}
            className={selectClass}
          >
            <option value="">-- Chọn lĩnh vực chuyên môn (Tùy chọn) --</option>
            {STANDARD_SPECIALIZATIONS.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
            <option value="OTHER">Khác (Tự nhập chuyên môn…)</option>
          </select>
        </Field>

        {specMode === "OTHER" && (
          <Field
            id="custom-specialization"
            label="Chi tiết chuyên môn khác *"
            error={errors.customSpec}
            hint="Nhập rõ chuyên môn cụ thể của chuyên viên."
          >
            <input
              {...describedBy("custom-specialization", errors.customSpec, "Nhập rõ chuyên môn cụ thể của chuyên viên.")}
              value={customSpec}
              onChange={(e) => {
                setCustomSpec(e.target.value)
                if (errors.customSpec) {
                  setErrors((prev) => {
                    const next = { ...prev }
                    delete next.customSpec
                    return next
                  })
                }
              }}
              autoComplete="off"
              placeholder="vd: Trị liệu nhận thức hành vi (CBT), Giới tính & xu hướng…"
              className={controlClass}
            />
          </Field>
        )}

        <Field
          id="new-phone"
          label="Số nội bộ / Máy nhánh (không bắt buộc)"
          error={errors.internalPhone}
          hint="Số máy nhánh tổng đài (vd: 104) hoặc hotline cố định (3-15 chữ số)."
        >
          <input
            {...describedBy("new-phone", errors.internalPhone, "Số máy nhánh tổng đài (vd: 104) hoặc hotline cố định (3-15 chữ số).")}
            name="internalPhone"
            type="tel"
            autoComplete="off"
            placeholder="vd: 104 hoặc 028.3725.2002"
            className={controlClass}
          />
        </Field>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" disabled={create.isPending} onClick={onClose} className={buttonClass.quiet}>
            Hủy
          </button>
          <button
            type="submit"
            disabled={create.isPending}
            aria-busy={create.isPending || undefined}
            className={buttonClass.primary}
          >
            <PendingLabel pending={create.isPending} idle="Tạo tài khoản" busy="Đang tạo…" />
          </button>
        </div>
      </form>
    </dialog>
  )
}
