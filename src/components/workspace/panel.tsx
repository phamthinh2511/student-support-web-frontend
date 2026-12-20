import Link from "next/link"
import { ArrowRight, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Thẻ nội dung chuẩn: nền trắng, viền mềm 1px, bo 16px, bóng môi trường mức 1. */
export function Panel({
  id,
  title,
  description,
  icon: Icon,
  iconClassName,
  aside,
  action,
  className,
  children,
}: {
  id: string
  title: string
  description?: string
  icon?: LucideIcon
  iconClassName?: string
  /** Phần tử nhỏ bên phải tiêu đề (chip đếm, ngày…). */
  aside?: React.ReactNode
  action?: { href: string; label: string }
  className?: string
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("ui-surface-hover ui-glass-surface flex min-w-0 scroll-mt-24 flex-col rounded-xl border border-white/40 bg-card/94 p-5 shadow-[0_12px_32px_rgb(2_20_24/0.28)] backdrop-blur-md print:border-line print:bg-card print:shadow-none", className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary", iconClassName)}>
              <Icon aria-hidden className="size-[18px]" />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg leading-7 font-semibold">
              {title}
            </h2>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        </div>
        {aside}
        {action && (
          <Link
            href={action.href}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary-soft"
          >
            {action.label}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </header>
      <div className="mt-4 flex min-w-0 flex-1 flex-col">{children}</div>
    </section>
  )
}

/** Huy hiệu trạng thái: bo bán nguyệt, nền nhạt. */
export function Chip({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-surface-low px-2.5 py-0.5 text-xs leading-4 font-medium tracking-[0.02em] whitespace-nowrap text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Khối giữ chỗ khi store chưa nạp: cùng hình dạng với nội dung thật. */
export function SkeletonRows({ rows = 3, label = "Đang tải…", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn("h-16 rounded-lg bg-surface-low/85 backdrop-blur-sm", className)} />
      ))}
    </div>
  )
}

export function EmptyState({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-lg border border-white/35 bg-surface-low/94 p-4 shadow-card backdrop-blur-sm">
      <p className="text-sm font-medium">{title}</p>
      {href && linkLabel && (
        <Link href={href} className="rounded-sm text-[13px] font-medium text-primary hover:underline">
          {linkLabel}
        </Link>
      )}
    </div>
  )
}
