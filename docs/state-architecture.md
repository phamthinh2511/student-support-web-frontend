# Kiến trúc state - Cổng chuyên viên

## Nguyên tắc phân tầng

| Loại state | Nơi giữ | Ví dụ |
|---|---|---|
| Dữ liệu từ server, có cache/refetch | **TanStack Query** | chi tiết sự kiện, lịch hẹn, hồ sơ, báo cáo |
| Dữ liệu server cần cập nhật realtime theo giây | **Zustand** (được React Query nạp ban đầu) | hàng đợi ticket, chuông thông báo |
| UI / client state dùng chung giữa nhiều trang | **Zustand** | bộ lọc, ca trực, nháp form |
| State cục bộ của 1 component/form | `useState` / react-hook-form | modal mở/đóng, giá trị input |

Quy tắc bảo mật cho store:
- Token đăng nhập **không** lưu trong store, chỉ nằm ở cookie httpOnly.
- Store có `persist` chỉ lưu các tùy chọn (bộ lọc, âm thanh, hồ sơ phiên). **Không** lưu nội dung tham vấn, ghi chú nội bộ hay từ khóa tìm kiếm (NFR-04).
- Logout gọi `resetSessionStores()` để xóa mọi dữ liệu sinh viên khỏi bộ nhớ.

## Sơ đồ

```mermaid
flowchart LR
  subgraph Server
    API[REST API]
    WS[WebSocket / SSE<br/>QueueRealtimeEvent]
    FCM[FCM web push]
  end

  subgraph RQ[TanStack Query cache]
    qReq["['requests', ticketQuery]"]
    qDetail["['request', id]"]
    qAppt["['appointments', appointmentQuery]"]
    qShift["['shift','current']"]
    qCfg["['config']"]
    qNoti["['notifications']"]
  end

  subgraph Zustand
    Auth[AuthStore<br/>user · status · expiresAt]
    Filter[FilterStore<br/>queueTab · ticketQuery<br/>appointmentView · appointmentQuery]
    Clock[SlaClockStore<br/>now 1s · config 3'/8'/15']
    Queue[TicketQueueStore<br/>byId · ids · selectedId<br/>freshIds · ackInFlight · realtime]
    Shift[DutyShiftStore<br/>current · myRole]
    Noti[NotificationStore<br/>items · urgentToastIds · soundEnabled]
    Draft[TicketDraftStore<br/>drafts by requestId<br/>memory-only]
  end

  API --> qReq & qDetail & qAppt & qShift & qCfg & qNoti
  Filter -- queryKey --> qReq
  Filter -- queryKey --> qAppt
  qReq -- hydrate --> Queue
  qShift -- setCurrent --> Shift
  qCfg -- setConfig --> Clock
  qNoti -- hydrate --> Noti
  WS -- applyEvent --> Queue
  WS -- NOTIFICATION --> Noti
  FCM -- onMessage --> Noti
  WS -. "REQUEST_UPDATED -> invalidate" .-> qDetail
  Clock -- now --> Queue
  Auth -- counselorId --> Queue
  Shift -- "isHandoverDue" --> Noti
```

## Mô tả từng store

### `useAuthStore` - [auth-store.ts](../src/stores/auth-store.ts)
- **State:** `user: AuthUser | null`, `status: "unknown" | "authenticated" | "unauthenticated"`, `expiresAt`
- **Actions:** `setSession(user, expiresAt)`, `clearSession()`
- **Selectors:** `selectUser`, `selectCounselorId`, `selectHasRole(...roles)`
- Persist `sessionStorage`, `skipHydration` (gọi `rehydratePersistedStores()` sau khi mount).
- Interceptor API: nhận `401` -> `resetSessionStores()` + chuyển về `/login`. Nhận `403` -> hiện trang "không có quyền" (BE đã ghi log DENIED).

### `useFilterStore` - [filter-store.ts](../src/stores/filter-store.ts)
- **State:** `queueTab: "active" | "sos" | "recontact" | "mine" | "closed"`, `ticketQuery: RequestListQuery`, `appointmentView`, `appointmentQuery`
- **Actions:** `setQueueTab` (áp preset), `patchTicketQuery` (đổi filter thì về trang 1), `resetTicketQuery`, `setAppointmentView`, `patchAppointmentQuery`
- `ticketQuery` dùng thẳng làm `queryKey` -> đổi filter là refetch.
- Tab `recontact` luôn lọc `NEED_RECONTACT` (FR-38: sự kiện quá hạn phản hồi luôn hiện).

### `useSlaClockStore` - [sla-clock-store.ts](../src/stores/sla-clock-store.ts)
- **State:** `now` (tick 1 giây), `config: { backupEscalationMinutes, overdueMinutes, contactResponseDeadlineMinutes }`
- **Actions:** `start()` trả về hàm dừng (đếm số subscriber, chỉ 1 `setInterval`), `setConfig()`
- Một đồng hồ dùng chung thay vì mỗi dòng ticket tự `setInterval`.

### `useTicketQueueStore` - [ticket-queue-store.ts](../src/stores/ticket-queue-store.ts)
- **State:** `byId`, `ids`, `selectedId`, `freshIds` (SOS mới chưa mở, để nhấp nháy dòng), `ackInFlight`, `realtime`, `lastSyncedAt`
- **Actions:** `hydrate`, `upsert`, `patch`, `applyEvent(QueueRealtimeEvent)`, `select`, `setRealtime`, `beginAcknowledge(id, me)` -> trả hàm rollback, `finishAcknowledge`
- **Hooks dẫn xuất:**
  - `useSortedQueue(filter?)`: sắp theo ưu tiên SLA: Quá hạn > SOS đã chuyển dự phòng > SOS mới > Cần liên hệ lại > SOS ngoài giờ > Khẩn cấp > ...
  - `useQueueCounters(counselorId)`: số đếm cho badge ở tab/sidebar
  - `useAckSla(item)`: phase + đếm ngược; chỉ dòng SOS chưa tiếp nhận mới re-render mỗi giây
- Luồng "Đã tiếp nhận" (US31):
  ```ts
  useMutation({
    mutationFn: (id) => api.acknowledge(id),
    onMutate: (id) => ({ rollback: queue.beginAcknowledge(id, me) }),
    onError: (err, id, ctx) => { ctx?.rollback(); if (err.code === "ALREADY_ACKNOWLEDGED") toast(err.message) },
    onSuccess: (res, id) => { queue.finishAcknowledge(id, res.request); qc.invalidateQueries({ queryKey: ["request", id] }) },
  })
  ```

### `useDutyShiftStore` - [duty-shift-store.ts](../src/stores/duty-shift-store.ts)
- **State:** `current: CurrentShiftView | null` (`shift`, `primary`, `backup`, `myRole`, `isWithinServiceHours`)
- **Selectors/helper:** `selectIsOnDuty`, `isHandoverDue(view, now)`: còn ≤ 15 phút hết ca thì nhắc bàn giao (US34).

### `useNotificationStore` - [notification-store.ts](../src/stores/notification-store.ts)
- **State:** `items: InAppNotification[]`, `urgentToastIds` (SOS / dự phòng / quá hạn: toast không tự đóng + âm thanh), `soundEnabled`
- **Actions:** `hydrate`, `push` (khử trùng lặp theo `notificationId`), `markRead`, `markAllRead`, `dismissToast`, `setSoundEnabled`
- **Selector:** `selectUnreadCount`
- Chỉ persist `soundEnabled`.

### `useTicketDraftStore` - [ticket-draft-store.ts](../src/stores/ticket-draft-store.ts)
- **State:** `drafts: Record<requestId, { internalNote, call, resolutionNote }>`
- **Actions:** `update`, `clear(requestId, field?)`, `clearAll`
- Chỉ giữ trong bộ nhớ: không mất chữ khi chuyển ticket, nhưng không ghi xuống storage.

## Quy tắc nghiệp vụ dùng chung - [lib/domain/sla.ts](../src/lib/domain/sla.ts)
- `getAckSla(req, now, cfg)`: phase `ON_TIME | BACKUP_ESCALATED | OVERDUE | OUT_OF_HOURS | ACKNOWLEDGED | NOT_APPLICABLE`
- `isAlertResponseOverdue(alert, now, cfg)`: FR-38
- `getCloseBlockers(detail, { resolutionNote }, myCounselorId)`: FR-39, FR-54, BR-06. Dùng để disable nút "Kết thúc" và liệt kê lý do.
- `compareQueueItems(now, cfg)`: comparator cho hàng đợi.

## Khởi động trong `(workspace)/layout.tsx` (client provider)

```tsx
useEffect(() => {
  rehydratePersistedStores()
  return useSlaClockStore.getState().start()
}, [])
// useQuery(['config']) -> setConfig ; useQuery(['shift','current']) -> setCurrent
// useQuery(['requests', ticketQuery]) -> hydrate ; mở WS -> applyEvent
```
