"use client"

import { useState } from "react"
import { resolveMediaUrl } from "@/lib/api/http"
import { cn } from "@/lib/utils"

function getInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim()
  if (!cleaned) return "?"
  const parts = cleaned.split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

export function UserAvatar({
  src,
  name,
  size = "md",
  className,
}: {
  src?: string | null
  name?: string | null
  size?: "sm" | "md" | "lg" | "xl"
  className?: string
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const resolved = resolveMediaUrl(src)
  const showImage = !!resolved && failedSrc !== resolved

  const sizeClass = {
    sm: "size-8 text-xs",
    md: "size-10 text-sm",
    lg: "size-12 text-base",
    xl: "size-20 text-xl",
  }[size]

  if (showImage) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={resolved}
        alt={name ? `Ảnh đại diện của ${name}` : "Ảnh đại diện"}
        onError={() => setFailedSrc(resolved)}
        className={cn("shrink-0 rounded-full border border-line bg-surface-low object-cover", sizeClass, className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-secondary-soft font-semibold text-secondary-ink",
        sizeClass,
        className,
      )}
    >
      {getInitials(name)}
    </span>
  )
}
