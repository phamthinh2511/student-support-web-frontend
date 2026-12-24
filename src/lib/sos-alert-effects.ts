"use client"

import { create } from "zustand"
import { isUnclaimedSos } from "@/lib/domain/sla"

const KNOWN_SOS_KEY = "ss-sos-known-ids"
const KNOWN_ESCALATED_KEY = "ss-sos-known-escalated"

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) audioCtx = new Ctx()
  return audioCtx
}

export function playSosChime(urgent = true) {
  const ctx = getAudioContext()
  if (!ctx || ctx.state !== "running") return

  const now = ctx.currentTime
  const freqs = urgent ? [880, 660, 880] : [523.25, 659.25]
  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(freq, now + idx * 0.16)
    gain.gain.setValueAtTime(0.001, now + idx * 0.16)
    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now + idx * 0.16)
    osc.stop(now + idx * 0.16 + 0.15)
  })
}

interface SosAlertPrefsState {
  soundEnabled: boolean
  notificationPermission: NotificationPermission | "unsupported"
  enableSound: () => Promise<void>
  disableSound: () => void
  syncNotificationPermission: () => void
  requestNotificationPermission: () => Promise<void>
}

export const useSosAlertPrefs = create<SosAlertPrefsState>()((set) => ({
  soundEnabled: false,
  notificationPermission: "unsupported",

  enableSound: async () => {
    const ctx = getAudioContext()
    if (ctx && ctx.state === "suspended") {
      await ctx.resume()
    }
    set({ soundEnabled: true })
    playSosChime(false)
  },

  disableSound: () => set({ soundEnabled: false }),

  syncNotificationPermission: () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      set({ notificationPermission: "unsupported" })
      return
    }
    set({ notificationPermission: Notification.permission })
  },

  requestNotificationPermission: async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      set({ notificationPermission: "unsupported" })
      return
    }
    const perm = await Notification.requestPermission()
    set({ notificationPermission: perm })
  },
}))

function readIdSet(key: string): Set<number> {
  if (typeof sessionStorage === "undefined") return new Set()
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return new Set()
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? new Set(arr.filter((n) => typeof n === "number")) : new Set()
  } catch {
    return new Set()
  }
}

function writeIdSet(key: string, set: Set<number>) {
  if (typeof sessionStorage === "undefined") return
  try {
    sessionStorage.setItem(key, JSON.stringify([...set]))
  } catch {
    // ignore storage quota errors
  }
}

export function showGenericSosBrowserNotification(pendingCount: number) {
  if (typeof window === "undefined" || !("Notification" in window)) return
  if (Notification.permission !== "granted") return
  try {
    new Notification("Cần tiếp nhận SOS khẩn cấp", {
      body:
        pendingCount > 1
          ? `Có ${pendingCount} sự kiện SOS đang chờ tiếp nhận trong hệ thống.`
          : "Có 1 sự kiện SOS mới đang chờ chuyên viên tiếp nhận.",
      tag: "counselor-sos-alert",
    })
  } catch {
    // ignore notification errors in restricted contexts
  }
}

export function processIncomingSosAlerts(
  items: { requestId: number; source: string; status: string; assignedTo: unknown; backupNotifiedAt: string | null; escalatedToSupervisorAt: string | null }[],
  soundEnabled: boolean,
) {
  const knownIds = readIdSet(KNOWN_SOS_KEY)
  const knownEscalated = readIdSet(KNOWN_ESCALATED_KEY)

  const pending = items.filter(isUnclaimedSos)

  // Ca đã có người nhận rồi bị trả lại phải kêu lần nữa, nên chỉ nhớ các ca còn đang chờ.
  for (const id of knownIds) if (!pending.some((i) => i.requestId === id)) knownIds.delete(id)

  let hasNewSos = false
  let hasNewEscalation = false

  for (const item of pending) {
    if (!knownIds.has(item.requestId)) {
      hasNewSos = true
      knownIds.add(item.requestId)
    }
    if ((item.backupNotifiedAt || item.escalatedToSupervisorAt) && !knownEscalated.has(item.requestId)) {
      hasNewEscalation = true
      knownEscalated.add(item.requestId)
    }
  }

  writeIdSet(KNOWN_SOS_KEY, knownIds)
  writeIdSet(KNOWN_ESCALATED_KEY, knownEscalated)

  if (hasNewSos || hasNewEscalation) {
    if (soundEnabled) playSosChime(true)
    showGenericSosBrowserNotification(pending.length)
  }
}
