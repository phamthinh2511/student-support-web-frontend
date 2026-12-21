import type { Metadata } from "next"
import Image from "next/image"
import { CalendarHeart, HeartHandshake, Info, ShieldCheck, Siren } from "lucide-react"
import { LoginForm } from "@/components/auth/login-form"
import { StarryBgToggle } from "@/components/common/starry-bg-toggle"

export const metadata: Metadata = { title: "Đăng nhập" }

// Ảnh động "Gỡ rối" (nguồn và cách dựng lại: login-animation/). Poster = khung đầu, nên lúc video bắt đầu không bị nhảy hình.
const LOOP = "/login/login-loop.mp4"
const POSTER = "/login/poster.jpg"
const ILLUSTRATION_ALT = "Minh họa chuyên viên trò chuyện với sinh viên; nỗi rối của sinh viên được gỡ dần thành một bông hoa"

const PROMISES = [
  { icon: Siren, label: "Tiếp nhận SOS trong 3 phút", tone: "text-rose-300" },
  { icon: CalendarHeart, label: "Lịch hẹn & hồ sơ hỗ trợ", tone: "text-sky-300" },
  { icon: ShieldCheck, label: "Phân quyền theo vai trò", tone: "text-teal-300" },
]

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh w-full flex-col lg:flex-row">
      <div className="hidden lg:absolute lg:top-6 lg:right-6 lg:z-20 lg:block">
        <StarryBgToggle variant="dark" showLabel />
      </div>

      {/* Cột trái: thông điệp và minh họa, chỉ mang tính giới thiệu. */}
      <section
        aria-labelledby="intro-title"
        className="relative flex w-full flex-col justify-between gap-8 overflow-hidden p-6 sm:p-8 lg:w-1/2 lg:p-14"
      >
        <div aria-hidden className="pointer-events-none absolute -top-24 -left-24 hidden size-96 rounded-full bg-teal-300/10 blur-3xl lg:block" />

        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-teal-200 ring-1 ring-white/25 backdrop-blur-md">
              <HeartHandshake aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-[15px] leading-5 font-semibold tracking-wider text-teal-200 uppercase">
                Cổng hỗ trợ tâm lý học đường
              </span>
              <span className="block truncate text-xs text-teal-100/80">Dành cho cán bộ và chuyên viên</span>
            </div>
          </div>
          <div className="shrink-0 lg:hidden">
            <StarryBgToggle variant="dark" showLabel />
          </div>
        </div>

        <div className="relative my-auto hidden flex-col items-center gap-8 py-4 lg:flex">
          <figure className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/20 bg-white/12 p-2 shadow-2xl backdrop-blur-md">
            <video
              src={LOOP}
              poster={POSTER}
              autoPlay
              muted
              loop
              playsInline
              aria-label={ILLUSTRATION_ALT}
              className="aspect-4/3 w-full rounded-xl object-cover motion-reduce:hidden"
            />
            {/* Người dùng chọn giảm chuyển động: chỉ hiện ảnh tĩnh. */}
            <Image
              src={POSTER}
              alt={ILLUSTRATION_ALT}
              width={1024}
              height={768}
              sizes="(min-width: 1024px) 32rem, 100vw"
              className="hidden aspect-4/3 w-full rounded-xl object-cover motion-reduce:block"
            />
            <figcaption className="absolute bottom-5 left-5 rounded-full bg-card/92 px-3.5 py-1.5 text-xs leading-4 font-medium tracking-[0.02em] text-foreground shadow-card backdrop-blur-md">
              Không gian an toàn, lắng nghe không phán xét
            </figcaption>
          </figure>
          <div className="max-w-lg space-y-3">
            <h2 id="intro-title" className="text-[32px] leading-10 font-semibold tracking-[-0.01em] text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.4)]">
              Đồng hành cùng sức khỏe tinh thần sinh viên
            </h2>
            <p className="text-base leading-[26px] text-pretty text-teal-50/85">
              Tiếp nhận yêu cầu hỗ trợ, điều phối SOS khẩn cấp và theo dõi lịch hẹn tham vấn trên cùng một nơi.
            </p>
          </div>
        </div>

        <ul className="relative hidden flex-wrap gap-3 lg:flex">
          {PROMISES.map(({ icon: Icon, label, tone }) => (
            <li key={label} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/12 px-3.5 py-2 text-white shadow-card backdrop-blur-md">
              <Icon aria-hidden className={`size-5 ${tone}`} />
              <span className="text-[13px] leading-[18px] font-medium">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Cột phải: biểu mẫu đăng nhập. */}
      <section aria-labelledby="login-title" className="flex w-full flex-1 items-center justify-center p-4 sm:p-12 lg:w-1/2 lg:p-16">
        <div className="w-full max-w-md rounded-2xl border border-white/45 bg-card/92 p-6 shadow-[0_24px_60px_rgb(2_20_24/0.45)] backdrop-blur-xl sm:p-10">
          <div className="mb-8 flex flex-col items-center text-center">
            <span className="mb-3 grid size-16 place-items-center rounded-full bg-surface-low text-primary shadow-card">
              <HeartHandshake aria-hidden className="size-8" />
            </span>
            <span className="text-xs leading-4 font-semibold tracking-widest text-primary uppercase">Cổng chuyên viên</span>
            <h1 id="login-title" className="mt-1 text-2xl leading-8 font-semibold">
              Đăng nhập hệ thống
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Dành cho chuyên viên tư vấn và quản trị viên</p>
          </div>

          <LoginForm />

          <div className="mt-8 space-y-1 rounded-md bg-surface-low p-3 text-center">
            <p className="text-xs leading-4 font-medium">Cần cấp quyền truy cập hoặc tài khoản mới?</p>
            <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <Info aria-hidden className="size-4 shrink-0 text-primary" />
              Liên hệ quản trị viên hệ thống của Phòng Công tác Sinh viên.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
