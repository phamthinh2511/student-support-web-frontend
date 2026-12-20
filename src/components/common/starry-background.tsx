"use client"

import { Suspense } from "react"
import { usePathname } from "next/navigation"
import { useStarryBgEnabled } from "@/lib/starry-bg-prefs"
import { cn } from "@/lib/utils"

type TwinkleStar = {
  left: string
  top: string
  size: number
  delay: string
  duration: string
}

type ShootingStar = {
  left: string
  top: string
  length: number
  delay: string
  duration: string
}

// Tọa độ cố định (không dùng Math.random) để tránh tuyệt đối lỗi Hydration Mismatch của Next.js.
const TWINKLE_STARS: readonly TwinkleStar[] = [
  { left: "6%", top: "12%", size: 3, delay: "0s", duration: "3.8s" },
  { left: "13%", top: "28%", size: 2, delay: "1.4s", duration: "4.6s" },
  { left: "19%", top: "9%", size: 3, delay: "0.7s", duration: "5.1s" },
  { left: "24%", top: "44%", size: 2.5, delay: "2.3s", duration: "4.2s" },
  { left: "29%", top: "19%", size: 3.5, delay: "1.9s", duration: "3.9s" },
  { left: "34%", top: "63%", size: 2, delay: "0.4s", duration: "4.8s" },
  { left: "39%", top: "14%", size: 2.5, delay: "2.8s", duration: "4.5s" },
  { left: "44%", top: "36%", size: 3, delay: "1.1s", duration: "3.7s" },
  { left: "48%", top: "8%", size: 2, delay: "3.1s", duration: "5.3s" },
  { left: "53%", top: "25%", size: 3.5, delay: "0.2s", duration: "4.1s" },
  { left: "58%", top: "51%", size: 3, delay: "2.5s", duration: "4.9s" },
  { left: "63%", top: "17%", size: 2.5, delay: "1.6s", duration: "3.6s" },
  { left: "68%", top: "39%", size: 2, delay: "0.9s", duration: "5.0s" },
  { left: "73%", top: "11%", size: 3.5, delay: "2.1s", duration: "4.3s" },
  { left: "78%", top: "29%", size: 2.5, delay: "0.5s", duration: "3.9s" },
  { left: "83%", top: "58%", size: 3, delay: "1.7s", duration: "4.7s" },
  { left: "88%", top: "16%", size: 2, delay: "3.0s", duration: "4.4s" },
  { left: "93%", top: "34%", size: 3, delay: "1.2s", duration: "5.2s" },
  { left: "9%", top: "66%", size: 2.5, delay: "2.0s", duration: "4.0s" },
  { left: "16%", top: "82%", size: 2, delay: "0.8s", duration: "5.1s" },
  { left: "27%", top: "74%", size: 3, delay: "2.6s", duration: "4.3s" },
  { left: "41%", top: "79%", size: 2.5, delay: "1.5s", duration: "4.6s" },
  { left: "56%", top: "71%", size: 3.5, delay: "0.3s", duration: "3.8s" },
  { left: "66%", top: "84%", size: 2, delay: "2.4s", duration: "4.9s" },
  { left: "75%", top: "68%", size: 2.5, delay: "1.0s", duration: "4.2s" },
  { left: "85%", top: "78%", size: 3, delay: "2.9s", duration: "4.5s" },
  { left: "91%", top: "61%", size: 2, delay: "0.6s", duration: "5.0s" },
  { left: "49%", top: "59%", size: 2.5, delay: "1.8s", duration: "3.9s" },
]

const SHOOTING_STARS: readonly ShootingStar[] = [
  { left: "32%", top: "6%", length: 130, delay: "0.6s", duration: "6.8s" },
  { left: "58%", top: "4%", length: 155, delay: "2.9s", duration: "7.6s" },
  { left: "82%", top: "9%", length: 140, delay: "1.5s", duration: "8.4s" },
  { left: "96%", top: "18%", length: 120, delay: "4.3s", duration: "7.2s" },
  { left: "70%", top: "24%", length: 145, delay: "5.8s", duration: "9.0s" },
  { left: "46%", top: "14%", length: 115, delay: "3.7s", duration: "8.1s" },
  { left: "92%", top: "36%", length: 125, delay: "6.9s", duration: "9.6s" },
]

function StarryCanvas({ isAuth, motionEnabled }: { isAuth: boolean; motionEnabled: boolean }) {
  return (
    <div
      aria-hidden="true"
      data-starry-root=""
      data-starry-mode={isAuth ? "auth" : "workspace"}
      data-starry-motion={motionEnabled ? "on" : "off"}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none print:hidden"
    >
      {/* Lớp 1: Ảnh nền bầu trời đêm xanh ngọc bích nguyên bản */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: 'url("/images/starry-mint-bg.webp")' }}
      />

      {/* Lớp 2: Lớp phủ chuyển sắc (Style A2: Login đậm sắc nét, Workspace dịu sương Mint dễ đọc chữ) */}
      <div
        className={cn(
          "absolute inset-0 transition-opacity duration-300",
          isAuth
            ? "bg-linear-to-b from-[#03161b]/28 via-[#042327]/12 to-[#031a1f]/45"
            : motionEnabled
              ? "bg-linear-to-br from-[#e7faf3]/74 via-[#f0fcf8]/78 to-[#d3f2e8]/72"
              : "bg-linear-to-br from-[#eafaf4]/86 via-[#f0fcf8]/88 to-[#dcf4ec]/84",
        )}
      />

      {/* Lớp 3: Các ngôi sao nhấp nháy nhẹ */}
      {motionEnabled && (
        <div className="absolute inset-0">
          {TWINKLE_STARS.map((star, idx) => (
            <span
              key={idx}
              className={cn(
                "starry-twinkle-dot absolute rounded-full",
                isAuth
                  ? "bg-white shadow-[0_0_8px_rgb(153_246_228/0.9)]"
                  : "bg-primary/65 shadow-[0_0_7px_rgb(20_184_166/0.65)]",
              )}
              style={
                {
                  left: star.left,
                  top: star.top,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  "--twinkle-delay": star.delay,
                  "--twinkle-dur": star.duration,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Lớp 4: Sao băng rơi chéo (đặt trên lớp sương Mint nhưng vẫn ở z-0 nên không cản click) */}
      {motionEnabled && (
        <div className="absolute inset-0">
          {SHOOTING_STARS.map((meteor, idx) => (
            <span
              key={idx}
              className={cn(
                "starry-shooting-star",
                isAuth ? "starry-shooting-star-dark" : "starry-shooting-star-light",
              )}
              style={
                {
                  left: meteor.left,
                  top: meteor.top,
                  width: `${meteor.length}px`,
                  "--shoot-delay": meteor.delay,
                  "--shoot-dur": meteor.duration,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}

function StarryBackgroundInner() {
  const pathname = usePathname()
  const isAuth = pathname === "/login" || (pathname?.startsWith("/login/") ?? false)
  const motionEnabled = useStarryBgEnabled()

  return <StarryCanvas isAuth={isAuth} motionEnabled={motionEnabled} />
}

export function StarryBackground() {
  // Next.js 16 cacheComponents: bọc usePathname() trong Suspense để prerender an toàn.
  return (
    <Suspense fallback={<StarryCanvas isAuth={false} motionEnabled={true} />}>
      <StarryBackgroundInner />
    </Suspense>
  )
}
