"use client"

import { useState } from "react"
import { resolveMediaUrl } from "@/lib/api/http"
import { cn } from "@/lib/utils"

const NAME_SUFFIXES = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "v"])
const LETTER_OR_DIGIT = /^[\p{L}\p{N}]/u

function firstGrapheme(word: string): string {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" })
    for (const part of seg.segment(word)) {
      return part.segment
    }
  }
  return Array.from(word)[0] ?? ""
}

function getInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim()
  if (!cleaned) return "?"
  const rawParts = cleaned.split(/\s+/).filter(Boolean)
  const parts = rawParts.filter((p) => !NAME_SUFFIXES.has(p.toLowerCase()))
  const words = parts.length > 0 ? parts : rawParts
  const letters = words.map(firstGrapheme).filter((g) => LETTER_OR_DIGIT.test(g))
  if (letters.length === 0) return "?"
  if (letters.length === 1) return letters[0].toUpperCase()
  return (letters[0] + letters[letters.length - 1]).toUpperCase()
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
