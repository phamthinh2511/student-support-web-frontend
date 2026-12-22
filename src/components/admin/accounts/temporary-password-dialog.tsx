"use client"

import { Check, Copy } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { USER_ROLE_LABEL } from "@/lib/domain/labels"
import type { CreatedAccount } from "@/lib/api/admin-users"
import { buttonClass } from "@/components/common/ui"

/**
 * Hộp hiển thị mật khẩu tạm dùng 1 lần.
 * Chặn Esc và click nền ngoài để tránh đóng nhầm trước khi quản trị viên sao chép.
 */
export function TemporaryPasswordDialog({
  account,
  title,
  onAcknowledge,
}: {
  account: CreatedAccount | null
  title: string
  onAcknowledge: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (account && !el.open) {
      setCopied(false)
      el.showModal()
    }
    if (!account && el.open) {
      el.close()
    }
  }, [account])

  async function handleCopy() {
    if (!account?.temporaryPassword) return
    try {
      await navigator.clipboard.writeText(account.temporaryPassword)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Trình duyệt chặn clipboard API: người dùng vẫn có thể chọn text bằng select-all.
    }
  }

  const roleText = account ? USER_ROLE_LABEL[account.user.role].toLowerCase() : "người dùng"

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] overscroll-contain rounded-xl border border-line bg-card p-0 text-foreground shadow-float backdrop:bg-ink/40"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <p id={descId} className="mt-2 text-sm text-muted-foreground">
          Gửi mật khẩu này cho{" "}
          <strong className="text-foreground" translate="no">
            {account?.user.username}
          </strong>{" "}
          qua kênh nội bộ. Hệ thống không lưu bản rõ nên chỉ hiển thị một lần; {roleText} nên đổi mật khẩu ngay sau lần đăng nhập đầu.
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-low px-3.5 py-2.5">
          <code className="min-w-0 flex-1 truncate font-mono text-base font-semibold tracking-wide select-all" translate="no">
            {account?.temporaryPassword}
          </code>
          <button type="button" onClick={() => void handleCopy()} className={buttonClass.rowQuiet}>
            {copied ? (
              <>
                <Check aria-hidden className="mr-1.5 size-3.5 text-primary" />
                Đã sao chép
              </>
            ) : (
              <>
                <Copy aria-hidden className="mr-1.5 size-3.5" />
                Sao chép
              </>
            )}
          </button>
        </div>

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onAcknowledge} className={buttonClass.primary}>
            Tôi đã ghi lại
          </button>
        </div>
      </div>
    </dialog>
  )
}
