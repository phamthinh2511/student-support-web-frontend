"use client"

import { Popover } from "@base-ui/react/popover"
import { useRouter } from "next/navigation"
import { ArrowRight, Eye, EyeOff, IdCard, LoaderCircle, LockKeyhole } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { safeNext } from "@/lib/auth"
import { cn } from "@/lib/utils"
import { signIn } from "@/lib/api/auth"
import { rehydratePersistedStores, useAuthStore } from "@/stores"
import type { ApiError } from "@/types"

type FieldErrors = Partial<Record<"username" | "password", string>>


const inputClass =
  "h-12 w-full rounded-md border border-transparent bg-surface-low pr-4 pl-11 text-sm text-foreground transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-outline focus:border-primary focus:bg-card focus:shadow-[0_0_0_3px_rgb(0_103_102/0.2)] focus:outline-none aria-invalid:border-sos aria-invalid:bg-card"

export function LoginForm() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  // Đã có phiên hợp lệ trong tab này thì vào thẳng trang chủ của vai trò.
  useEffect(() => {
    rehydratePersistedStores()
    const { status, user } = useAuthStore.getState()
    if (status === "authenticated" && user) {
      router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), user.role))
    }
  }, [router])

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const username = String(data.get("username") ?? "").trim()
    const password = String(data.get("password") ?? "")

    const errors: FieldErrors = {}
    if (!username) errors.username = "Nhập tài khoản hoặc email đơn vị."
    if (!password) errors.password = "Nhập mật khẩu."
    setFieldErrors(errors)
    setFormError(null)
    if (errors.username) return usernameRef.current?.focus()
    if (errors.password) return passwordRef.current?.focus()

    setPending(true)
    try {
      const user = await signIn({ username, password })
      // Next giữ trang cũ ẩn trong DOM (cacheComponents): không để mật khẩu nằm lại trong ô nhập
      if (passwordRef.current) passwordRef.current.value = ""
      router.replace(safeNext(new URLSearchParams(window.location.search).get("next"), user.role))
    } catch (err) {
      const apiError = err as ApiError
      setFormError(apiError.message ?? "Không đăng nhập được. Thử lại sau ít phút.")
      setPending(false)
      passwordRef.current?.select()
    }
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      <div aria-live="polite">
        {formError && (
          <p role="alert" className="rounded-md border border-sos/30 bg-sos-soft px-3.5 py-2.5 text-sm font-medium text-sos-ink">
            {formError}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="username" className="block text-[13px] leading-[18px] font-medium">
          Tài khoản / Email đơn vị
        </label>
        <div className="relative flex items-center">
          <IdCard aria-hidden className="pointer-events-none absolute left-3.5 size-5 text-outline" />
          <input
            ref={usernameRef}
            id="username"
            name="username"
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="vd: cv101…"
            aria-invalid={!!fieldErrors.username}
            aria-describedby={fieldErrors.username ? "username-error" : undefined}
            className={inputClass}
          />
        </div>
        {fieldErrors.username && (
          <p id="username-error" className="text-xs font-medium text-sos-ink">
            {fieldErrors.username}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="password" className="text-[13px] leading-[18px] font-medium">
            Mật khẩu
          </label>
          <Popover.Root>
            <Popover.Trigger className="cursor-pointer rounded-sm text-xs leading-4 font-medium tracking-[0.02em] text-primary hover:underline">
              Quên mật khẩu?
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
                <Popover.Popup className="ui-popover-popup w-64 rounded-lg border border-line bg-card p-3 text-xs leading-5 text-muted-foreground shadow-float focus:outline-none">
                  Mật khẩu nội bộ do quản trị viên cấp lại. Liên hệ trưởng bộ phận hoặc quản trị viên hệ thống.
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>
        <div className="relative flex items-center">
          <LockKeyhole aria-hidden className="pointer-events-none absolute left-3.5 size-5 text-outline" />
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Nhập mật khẩu công vụ…"
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "password-error" : undefined}
            className={cn(inputClass, "pr-12")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            aria-pressed={showPassword}
            className="absolute right-1 grid size-10 place-items-center rounded-md text-outline transition-colors hover:text-foreground"
          >
            {showPassword ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </button>
        </div>
        {fieldErrors.password && (
          <p id="password-error" className="text-xs font-medium text-sos-ink">
            {fieldErrors.password}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-primary text-[15px] leading-5 font-semibold text-primary-foreground shadow-raised transition-[transform,background-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover hover:shadow-float enabled:active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-progress disabled:opacity-80"
      >
        {pending ? (
          <>
            <LoaderCircle aria-hidden className="size-5 motion-safe:animate-spin" />
            Đang xác thực…
          </>
        ) : (
          <>
            Đăng nhập hệ thống
            <ArrowRight aria-hidden className="size-5" />
          </>
        )}
      </button>
    </form>
  )
}
