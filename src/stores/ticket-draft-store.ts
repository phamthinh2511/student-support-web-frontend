// TicketDraftStore - bản nháp form trong màn hình chi tiết sự kiện
// (ghi chú nội bộ, kết quả cuộc gọi, ghi chú đóng sự kiện) để không mất chữ
// khi chuyển qua lại giữa các ticket trong ca trực.
// CHỈ giữ trong bộ nhớ (không persist) vì nội dung nhạy cảm (NFR-04).

import { create } from "zustand"
import type { CallResult, CallTarget, ID } from "@/types"

export interface TicketDraft {
  internalNote: string
  call: { targetType: CallTarget; contactId: ID | null; result: CallResult | null; note: string }
  resolutionNote: string
}

const EMPTY_DRAFT: TicketDraft = {
  internalNote: "",
  call: { targetType: "STUDENT", contactId: null, result: null, note: "" },
  resolutionNote: "",
}

interface TicketDraftState {
  drafts: Record<ID, TicketDraft>
  update: (requestId: ID, patch: Partial<TicketDraft>) => void
  clear: (requestId: ID, field?: keyof TicketDraft) => void
  clearAll: () => void
}

export const useTicketDraftStore = create<TicketDraftState>()((set) => ({
  drafts: {},
  update: (requestId, patch) =>
    set((s) => ({ drafts: { ...s.drafts, [requestId]: { ...(s.drafts[requestId] ?? EMPTY_DRAFT), ...patch } } })),
  clear: (requestId, field) =>
    set((s) => {
      if (!field) {
        const drafts = { ...s.drafts }
        delete drafts[requestId]
        return { drafts }
      }
      const cur = s.drafts[requestId]
      return cur ? { drafts: { ...s.drafts, [requestId]: { ...cur, [field]: EMPTY_DRAFT[field] } } } : s
    }),
  // Gọi khi logout để không để lại nội dung trong bộ nhớ.
  clearAll: () => set({ drafts: {} }),
}))

export const selectDraft = (requestId: ID) => (s: TicketDraftState) => s.drafts[requestId] ?? EMPTY_DRAFT
