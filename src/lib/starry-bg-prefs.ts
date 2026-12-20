"use client"

import { useSyncExternalStore } from "react"

const STORAGE_KEY = "se100:starry-bg-enabled"
const CHANGE_EVENT = "se100:starry-bg-prefs-change"

function getServerSnapshot(): boolean {
  return true
}

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "false"
  } catch {
    return true
  }
}

function subscribe(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      callback()
    }
  }
  const onCustom = () => callback()

  window.addEventListener("storage", onStorage)
  window.addEventListener(CHANGE_EVENT, onCustom)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(CHANGE_EVENT, onCustom)
  }
}

/** Đọc trạng thái bật/tắt hiệu ứng nền sao rơi (lưu localStorage, an toàn SSR). */
export function useStarryBgEnabled(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/** Đảo trạng thái bật/tắt hiệu ứng sao rơi và đồng bộ ngay giữa các thành phần. */
export function toggleStarryBg(): void {
  const next = !getSnapshot()
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "true" : "false")
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage (chế độ riêng tư nghiêm ngặt).
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
