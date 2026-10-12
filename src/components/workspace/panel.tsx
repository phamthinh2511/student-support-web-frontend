import Link from "next/link"
import { ArrowRight, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Khối nội dung chuẩn: viền 3px + bóng cứng 5px, tiêu đề in hoa Space Grotesk. */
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
      className={cn("nb-border-lg nb-shadow-lg flex min-w-0 scroll-mt-24 flex-col bg-card p-4 md:p-6", className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-[2.5px] border-edge pb-2">
        <div className="flex min-w-0 items-center gap-2">
          {Icon && <Icon aria-hidden className={cn("size-6 shrink-0", iconClassName)} strokeWidth={2.25} />}
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg leading-tight font-bold tracking-wide uppercase">
              {title}
            </h2>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
        </div>
        {aside}
        {action && (
          <Link
            href={action.href}
            className="nb-label inline-flex shrink-0 items-center gap-1 text-xs underline decoration-2 underline-offset-4 hover:bg-canary"
          >
            {action.label}
            <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
          </Link>
        )}
      </header>
      <div className="mt-4 flex min-w-0 flex-1 flex-col">{children}</div>
    </section>
  )
}

/** Chip nhãn in hoa, viền mực. */
export function Chip({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("nb-label inline-flex items-center gap-1 border-[1.5px] border-edge px-2 py-0.5 text-[10px] whitespace-nowrap", className)}>
      {children}
    </span>
  )
}

/** Khối giữ chỗ khi store chưa nạp: cùng hình dạng với nội dung thật. */
export function SkeletonRows({ rows = 3, label = "Đang tải…", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn("nb-border-sm h-16 bg-muted", className)} />
      ))}
    </div>
  )
}

export function EmptyState({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 border-2 border-dashed border-edge bg-sand p-4">
      <p className="font-semibold">{title}</p>
      {href && linkLabel && (
        <Link href={href} className="nb-label text-xs underline decoration-2 underline-offset-4 hover:bg-canary">
          {linkLabel}
        </Link>
      )}
    </div>
  )
}
