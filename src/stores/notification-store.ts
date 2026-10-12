// NotificationStore - chuông thông báo trong app + toast khẩn cấp.
// Nguồn: GET /notifications (hydrate) + sự kiện realtime "NOTIFICATION"
// + FCM web push khi tab đang mở (onMessage).

import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"
import type { ID, InAppNotification, NotificationType } from "@/types"

/** Loại thông báo phải bật âm thanh + toast không tự đóng. */
const URGENT_TYPES: NotificationType[] = ["SOS_INTERNAL", "BACKUP_ESCALATION", "OVERDUE_ESCALATION"]

interface NotificationState {
  items: InAppNotification[]
  /** Toast khẩn đang hiển thị, đóng thủ công. */
  urgentToastIds: ID[]
  soundEnabled: boolean

  hydrate: (items: InAppNotification[]) => void
  push: (item: InAppNotification) => void
  markRead: (id: ID) => void
  markAllRead: () => void
  dismissToast: (id: ID) => void
  setSoundEnabled: (on: boolean) => void
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set) => ({
      items: [],
      urgentToastIds: [],
      soundEnabled: true,

      hydrate: (items) => set({ items }),
      push: (item) =>
        set((s) =>
          s.items.some((i) => i.notificationId === item.notificationId)
            ? s
            : {
                items: [item, ...s.items].slice(0, 200),
                urgentToastIds: URGENT_TYPES.includes(item.type) ? [...s.urgentToastIds, item.notificationId] : s.urgentToastIds,
              },
        ),
      markRead: (id) => {
        const at = new Date().toISOString()
        set((s) => ({ items: s.items.map((i) => (i.notificationId === id && !i.readAt ? { ...i, readAt: at } : i)) }))
      },
      markAllRead: () => {
        const at = new Date().toISOString()
        set((s) => ({ items: s.items.map((i) => (i.readAt ? i : { ...i, readAt: at })) }))
      },
      dismissToast: (id) => set((s) => ({ urgentToastIds: s.urgentToastIds.filter((x) => x !== id) })),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
    }),
    {
      name: "ss-notification-prefs",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Chỉ lưu tùy chọn, không lưu nội dung thông báo.
      partialize: ({ soundEnabled }) => ({ soundEnabled }),
    },
  ),
)

export const selectUnreadCount = (s: NotificationState) => s.items.reduce((n, i) => n + (i.readAt ? 0 : 1), 0)
