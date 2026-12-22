"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useId, useRef } from "react"
import { cn } from "@/lib/utils"

// ----------------------------- Khung trang ---------------------------

export function PageHeader({ title, actions }: { title: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.01em] text-ink">{title}</h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({
  title,
  titleId,
  className,
  children,
}: {
  title?: string
  titleId?: string
  className?: string
  children: React.ReactNode
}) {
  const fallbackId = useId()
  const id = titleId ?? fallbackId
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={cn("ui-surface-hover min-w-0 rounded-xl border border-line bg-card p-5 shadow-card print:shadow-none", className)}
    >
      {title && (
        <h2 id={id} className="mb-4 text-base leading-6 font-semibold">
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

// ----------------------------- Biểu mẫu ------------------------------

export const controlClass =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)] placeholder:text-outline focus:border-primary focus:shadow-[0_0_0_3px_rgb(0_103_102/0.2)] focus:outline-none aria-invalid:border-sos disabled:bg-surface-low disabled:text-muted-foreground"

/** Native <select>: đặt nền và màu chữ rõ ràng để không lệch theo chế độ tối của hệ điều hành. */
export const selectClass = cn(controlClass, "cursor-pointer bg-card pr-8 text-foreground")

export function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[13px] leading-[18px] font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-sos-ink">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

/** Thuộc tính a11y cho control gắn với <Field>. */
export function describedBy(id: string, error?: string, hint?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const
}

// ----------------------------- Nút ----------------------------------

export const buttonClass = {
  primary:
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold whitespace-nowrap text-primary-foreground shadow-card transition-[transform,background-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover hover:shadow-raised enabled:active:scale-[0.98] disabled:cursor-not-allowed aria-[busy=true]:cursor-progress disabled:opacity-70",
  secondary:
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-secondary/35 bg-card px-4 text-sm font-semibold whitespace-nowrap text-secondary-ink transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-secondary/60 hover:bg-secondary-soft/70 enabled:active:scale-[0.98] disabled:opacity-60",
  quiet:
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium whitespace-nowrap text-foreground transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-primary/60 hover:bg-surface-low enabled:active:scale-[0.98] disabled:opacity-60",
  danger:
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-sos px-4 text-sm font-semibold whitespace-nowrap text-white transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-sos-ink enabled:active:scale-[0.98] disabled:cursor-not-allowed aria-[busy=true]:cursor-progress disabled:opacity-70",
  softDanger:
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-rose-300 bg-rose-600 px-4 text-sm font-semibold whitespace-nowrap text-white transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-rose-700 enabled:active:scale-[0.98] disabled:cursor-not-allowed aria-[busy=true]:cursor-progress disabled:opacity-70",
  /** Nút nhỏ trong bảng, giữ vùng chạm 44px trên mobile và 36px trên desktop. */
  rowPrimary:
    "inline-flex min-h-11 items-center rounded-lg bg-primary px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-primary-foreground transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover enabled:active:scale-[0.98] disabled:opacity-60 lg:min-h-9 lg:py-1",
  rowQuiet:
    "inline-flex min-h-11 items-center rounded-lg border border-input bg-card px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-primary/60 hover:bg-surface-low enabled:active:scale-[0.98] disabled:opacity-60 lg:min-h-9 lg:py-1",
  rowDestructive:
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-card px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-rose-700 transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:bg-rose-50 enabled:active:scale-[0.98] disabled:opacity-60 lg:min-h-9 lg:py-1",
}

/** Giữ nguyên bề rộng nút khi nhãn đổi giữa trạng thái thường và đang gửi. */
export function PendingLabel({
  pending,
  idle,
  busy = "Đang xử lý…",
}: {
  pending?: boolean
  idle: string
  busy?: string
}) {
  return (
    <span className="inline-grid">
      <span className={cn("col-start-1 row-start-1", pending && "invisible")}>{idle}</span>
      <span className={cn("col-start-1 row-start-1", !pending && "invisible")}>{busy}</span>
    </span>
  )
}

// ----------------------------- Thông báo -----------------------------

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "error"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md px-3.5 py-2.5 text-sm font-medium",
        tone === "error" && "border border-sos/35 bg-sos-soft/95 text-sos-ink shadow-card",
        tone === "success" && "border border-primary/25 bg-primary-soft/95 text-accent-foreground shadow-card",
        tone === "info" && "border border-secondary/25 bg-secondary-soft/95 text-secondary-ink shadow-card",
      )}
    >
      {children}
    </p>
  )
}

// ----------------------------- Hộp xác nhận --------------------------

/**
 * Hộp xác nhận cho thao tác khó hoàn tác (khóa, từ chối tài khoản).
 * Dùng <dialog> gốc: có sẵn bẫy focus, Esc để đóng và trả focus về nút mở.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "primary",
  pending,
  confirmDisabled,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean
  title: string
  description: React.ReactNode
  confirmLabel: string
  tone?: "primary" | "danger" | "softDanger"
  pending?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  onClose: () => void
  /** Trường nhập thêm (lý do, ghi chú…) hiển thị dưới phần mô tả. */
  children?: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        if (pending) e.preventDefault()
      }}
      onClose={() => {
        if (!pending) onClose()
      }}
      onClick={(e) => {
        if (!pending && e.target === e.currentTarget) onClose()
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] overscroll-contain rounded-xl border border-line bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <div id={descId} className="mt-2 text-sm text-muted-foreground">{description}</div>
        {children && <div className="mt-4 space-y-4">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} disabled={pending} className={buttonClass.quiet} autoFocus={!children}>
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending || confirmDisabled}
            aria-busy={pending || undefined}
            className={
              tone === "danger"
                ? buttonClass.danger
                : tone === "softDanger"
                  ? buttonClass.softDanger
                  : buttonClass.primary
            }
          >
            <PendingLabel pending={pending} idle={confirmLabel} busy="Đang xử lý…" />
          </button>
        </div>
      </div>
    </dialog>
  )
}

// ----------------------------- Bộ lọc trên URL -----------------------

/**
 * Đọc/ghi tham số truy vấn để bộ lọc có thể chia sẻ và giữ khi tải lại.
 * Cần nằm trong <Suspense> (useSearchParams chỉ có lúc chạy).
 */
export function useSearchParamState() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const set = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      const qs = next.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [params, pathname, router],
  )

  return { params, set }
}

/** Đếm số dòng kết quả cho trình đọc màn hình sau khi lọc. */
export function ResultCount({ count, noun, className }: { count: number; noun: string; className?: string }) {
  return (
    <p aria-live="polite" className={cn("text-xs text-muted-foreground", className)}>
      <span className="tabular-nums">{count}</span> {noun}
    </p>
  )
}
