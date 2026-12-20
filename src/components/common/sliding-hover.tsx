"use client"

import { useCallback, useRef } from "react"
import { cn } from "@/lib/utils"

/**
 * Gắn thanh trượt hover theo con trỏ chuột (zero re-render, chỉ bật trên mouse/pen).
 * Dùng chung cho menu sidebar (`mode="pill"`) và hàng bảng (`mode="row"`).
 */
export function useSlidingHover<T extends HTMLElement>({
  selector,
  mode,
}: {
  selector: string
  mode: "pill" | "row"
}) {
  const containerRef = useRef<T | null>(null)
  const indicatorRef = useRef<HTMLSpanElement | null>(null)
  const activeElRef = useRef<HTMLElement | null>(null)
  const visibleRef = useRef(false)

  const onPointerOver = useCallback(
    (e: React.PointerEvent<T>) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return
      const container = containerRef.current
      const indicator = indicatorRef.current
      if (!container || !indicator) return

      const rawTarget = e.target as HTMLElement | null
      const item = rawTarget?.closest(selector) as HTMLElement | null
      if (!item || !container.contains(item)) return
      if (activeElRef.current === item && visibleRef.current) return
      activeElRef.current = item

      const cRect = container.getBoundingClientRect()
      const iRect = item.getBoundingClientRect()
      const x = iRect.left - cRect.left
      const y = iRect.top - cRect.top

      const apply = () => {
        if (mode === "row") {
          indicator.style.width = `${container.offsetWidth}px`
          indicator.style.height = `${iRect.height}px`
          indicator.style.transform = `translate3d(0px, ${y}px, 0)`
        } else {
          indicator.style.width = `${iRect.width}px`
          indicator.style.height = `${iRect.height}px`
          indicator.style.transform = `translate3d(${x}px, ${y}px, 0)`
        }
      }

      if (!visibleRef.current) {
        // Lần rê đầu tiên: đặt đúng vị trí ngay lập tức để không bay từ (0, 0).
        const prevTransition = indicator.style.transition
        indicator.style.transition = "none"
        apply()
        void indicator.offsetHeight
        indicator.style.transition = prevTransition
        indicator.style.opacity = "1"
        visibleRef.current = true
      } else {
        apply()
      }
    },
    [mode, selector],
  )

  const onPointerLeave = useCallback((e: React.PointerEvent<T>) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return
    const indicator = indicatorRef.current
    activeElRef.current = null
    visibleRef.current = false
    if (indicator) indicator.style.opacity = "0"
  }, [])

  return { containerRef, indicatorRef, onPointerOver, onPointerLeave }
}

/**
 * Bọc một thẻ `<table>` để hiển thị thanh nhấn trượt theo hàng đang rê chuột.
 */
export function SlidingTableHover({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const { containerRef, indicatorRef, onPointerOver, onPointerLeave } = useSlidingHover<HTMLDivElement>({
    selector: "tbody > tr",
    mode: "row",
  })

  return (
    <div
      ref={containerRef}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      className={cn("relative min-w-full w-fit", className)}
    >
      <span ref={indicatorRef} aria-hidden className="ui-table-hover-bar" />
      <div className="relative z-10">{children}</div>
    </div>
  )
}
