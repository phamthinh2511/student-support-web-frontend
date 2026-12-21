"use client"

import { Sparkles } from "lucide-react"
import { toggleStarryBg, useStarryBgEnabled } from "@/lib/starry-bg-prefs"
import { cn } from "@/lib/utils"

type StarryBgToggleProps = {
  variant?: "header" | "dark"
  showLabel?: boolean
  className?: string
}

export function StarryBgToggle({ variant = "header", showLabel = false, className }: StarryBgToggleProps) {
  const enabled = useStarryBgEnabled()
  const label = enabled ? "Tắt hiệu ứng sao rơi" : "Bật hiệu ứng sao rơi"

  return (
    <button
      type="button"
      onClick={toggleStarryBg}
      aria-pressed={enabled}
      aria-label={label}
      title={label}
      data-testid="starry-bg-toggle"
      className={cn(
        "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.98] motion-reduce:active:scale-100",
        variant === "dark"
          ? enabled
            ? "border-white/25 bg-[#062428]/55 text-teal-100 backdrop-blur-md hover:bg-[#062428]/75"
            : "border-white/15 bg-[#062428]/35 text-teal-100/65 backdrop-blur-md hover:bg-[#062428]/55 hover:text-teal-50"
          : enabled
            ? "border-primary/30 bg-primary-soft text-accent-foreground hover:bg-primary-soft/80"
            : "border-line bg-surface-low text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      <Sparkles aria-hidden className="size-3.5 shrink-0" />
      <span className={showLabel ? "inline" : "hidden 2xl:inline"}>Sao rơi</span>
    </button>
  )
}
