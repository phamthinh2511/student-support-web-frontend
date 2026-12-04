// Push trình duyệt qua Firebase Cloud Messaging: BE gửi khi SOS bị báo dự phòng (3 phút)
// hoặc leo thang giám sát (8 phút). Thiếu biến NEXT_PUBLIC_FIREBASE_* thì tự tắt, app vẫn chạy.

import { getApps, initializeApp } from "firebase/app"
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging"
import { request, USE_BACKEND } from "@/lib/api/http"

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
}
const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? ""

export const WEB_PUSH_CONFIGURED = USE_BACKEND && Object.values(config).every(Boolean) && VAPID_KEY !== ""

// Dùng để gỡ token khi đăng xuất. signOut xóa localStorage sau khi gỡ xong.
const TOKEN_KEY = "se100.webPushToken"
let stopForeground: (() => void) | null = null

async function messaging() {
  if (!WEB_PUSH_CONFIGURED || typeof window === "undefined" || !(await isSupported())) return null
  return getMessaging(getApps()[0] ?? initializeApp(config))
}

/** Xin quyền, lấy token và đăng ký với BE. Gọi khi chuyên viên/quản trị đã đăng nhập. Không bao giờ ném lỗi. */
export async function enableWebPush(): Promise<void> {
  try {
    const m = await messaging()
    if (!m) return
    const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission
    if (permission !== "granted") return
    // Service worker không đọc được env của Next: truyền cấu hình (đều là giá trị công khai) qua query.
    await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${new URLSearchParams(config)}`)
    // Lần đầu SW còn đang cài: getToken lúc đó lỗi "no active Service Worker", nên chờ SW kích hoạt.
    const registration = await navigator.serviceWorker.ready
    const token = await getToken(m, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
    if (!token) return
    await request("/devices/token", { method: "PUT", body: { fcmToken: token, platform: "WEB" } })
    localStorage.setItem(TOKEN_KEY, token)
    // Tab đang mở thì FCM không tự hiện thông báo: tự hiện để chuyên viên không bỏ lỡ.
    stopForeground ??= onMessage(m, (payload) => {
      void registration.showNotification(payload.notification?.title ?? "SOS cần xử lý", {
        body: payload.notification?.body,
        data: payload.data,
        tag: payload.data?.requestId ? `sos-${payload.data.requestId}` : undefined,
      })
    })
  } catch (e) {
    console.warn("[push] Không bật được thông báo trình duyệt:", e)
  }
}

/** Gỡ token khỏi BE và Firebase khi đăng xuất, để máy dùng chung không nhận thông báo của người trước. */
export async function disableWebPush(): Promise<void> {
  const token = typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)
  if (!token) return
  try {
    await request("/devices/token/unregister", { method: "POST", body: { fcmToken: token } })
    const m = await messaging()
    if (m) await deleteToken(m)
  } catch {
    // Token còn sót sẽ bị BE xóa khi FCM báo không hợp lệ.
  } finally {
    stopForeground?.()
    stopForeground = null
    localStorage.removeItem(TOKEN_KEY)
  }
}
