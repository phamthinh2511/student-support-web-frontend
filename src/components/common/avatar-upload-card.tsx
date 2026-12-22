"use client"

import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Camera, Loader2, Trash2 } from "lucide-react"
import { ACCOUNT_QUERY_KEY, accountApi } from "@/lib/api/account"
import { UserAvatar } from "@/components/common/user-avatar"
import { buttonClass, Card, ConfirmDialog, Notice } from "@/components/common/ui"
import { useAuthStore } from "@/stores"
import type { ApiError } from "@/types"

const MAX_AVATAR_BYTES = 5 * 1024 * 1024

export function AvatarUploadCard({
  name,
  avatarUrl,
  loading = false,
}: {
  name: string
  avatarUrl?: string | null
  loading?: boolean
}) {
  const qc = useQueryClient()
  const setAvatarUrl = useAuthStore((s) => s.setAvatarUrl)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const uploadMut = useMutation({
    mutationFn: (file: File) => accountApi.uploadAvatar(file),
    onSuccess: (res) => {
      setAvatarUrl(res.avatarUrl)
      void qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEY })
      setFeedback({ tone: "success", text: "Đã cập nhật ảnh đại diện." })
    },
    onError: (err: ApiError) =>
      setFeedback({ tone: "error", text: err.message ?? "Không thể tải ảnh đại diện." }),
  })

  const deleteMut = useMutation({
    mutationFn: () => accountApi.deleteAvatar(),
    onSuccess: () => {
      setConfirmDeleteOpen(false)
      setAvatarUrl(null)
      void qc.invalidateQueries({ queryKey: ACCOUNT_QUERY_KEY })
      setFeedback({ tone: "success", text: "Đã xóa ảnh đại diện." })
    },
    onError: (err: ApiError) => {
      setConfirmDeleteOpen(false)
      setFeedback({ tone: "error", text: err.message ?? "Không thể xóa ảnh đại diện." })
    },
  })

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setFeedback({ tone: "error", text: "Vui lòng chọn tệp ảnh định dạng JPEG, PNG hoặc WebP." })
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setFeedback({ tone: "error", text: "Dung lượng ảnh tối đa là 5MB." })
      return
    }
    setFeedback(null)
    uploadMut.mutate(file)
  }

  const busy = uploadMut.isPending || deleteMut.isPending

  return (
    <Card title="Ảnh đại diện">
      {loading ? (
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between" aria-busy="true">
          <div className="flex items-center gap-4">
            <div className="size-24 shrink-0 animate-pulse rounded-full bg-surface-container" />
            <div className="space-y-2">
              <div className="h-4 w-64 max-w-full animate-pulse rounded bg-surface-container" />
              <div className="h-3.5 w-44 max-w-full animate-pulse rounded bg-surface-low" />
            </div>
          </div>
          <div className="h-11 w-36 animate-pulse rounded-lg bg-surface-container" />
        </div>
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <UserAvatar src={avatarUrl} name={name} size="xl" />
            <p className="max-w-md text-sm text-muted-foreground">
              Ảnh sẽ được tự động cắt vuông 256×256 JPEG. Hỗ trợ JPEG, PNG, WebP (tối đa 5MB).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Chọn ảnh đại diện"
              className="hidden"
              onChange={handleFileChange}
              data-testid="avatar-file-input"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className={buttonClass.secondary}
            >
              {uploadMut.isPending ? (
                <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
              ) : (
                <Camera aria-hidden className="size-4" />
              )}
              Tải ảnh mới
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteOpen(true)}
                className={buttonClass.quiet}
              >
                {deleteMut.isPending ? (
                  <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
                ) : (
                  <Trash2 aria-hidden className="size-4" />
                )}
                Xóa ảnh
              </button>
            )}
          </div>
        </div>
      )}

      <div aria-live="polite" className="mt-4 empty:hidden">
        {feedback && <Notice tone={feedback.tone}>{feedback.text}</Notice>}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        tone="softDanger"
        title="Xóa ảnh đại diện?"
        description="Ảnh đại diện hiện tại sẽ được gỡ khỏi tài khoản của bạn và chuyển về chữ cái viết tắt."
        confirmLabel="Xóa ảnh"
        pending={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </Card>
  )
}
