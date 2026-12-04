/* Service worker nhận push FCM khi tab đã đóng hoặc ở nền (xem src/lib/push/web-push.ts).
   Đăng ký trước importScripts để Firebase không chặn sự kiện bấm vào thông báo. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const fcm = data.FCM_MSG && data.FCM_MSG.data ? data.FCM_MSG.data : data
  const id = Number(fcm && fcm.requestId)
  const url = new URL(Number.isInteger(id) && id > 0 ? `/tickets/${id}` : "/tickets", self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url === url)
      return open ? open.focus() : self.clients.openWindow(url)
    }),
  )
})

importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js")
importScripts("https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js")

const params = new URL(self.location.href).searchParams
firebase.initializeApp({
  apiKey: params.get("apiKey"),
  authDomain: params.get("authDomain"),
  projectId: params.get("projectId"),
  storageBucket: params.get("storageBucket"),
  messagingSenderId: params.get("messagingSenderId"),
  appId: params.get("appId"),
})
// Thông báo có phần notification nên SDK tự hiển thị khi chạy nền.
firebase.messaging()
