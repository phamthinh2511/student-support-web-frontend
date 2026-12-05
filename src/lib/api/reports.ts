// API Báo cáo & Thống kê (SE1-45, SE1-46, SE1-75, FR-51).
// Kết nối trực tiếp với SE100-Backend khi USE_BACKEND = true cho SUPPORT_DEMAND & APPOINTMENTS;
// các loại báo cáo chưa có API hoặc chế độ offline sử dụng mockCounselorApi.

import { mockCounselorApi } from "@/mocks"
import { useAuthStore } from "@/stores"
import type {
  AppointmentsReport,
  ID,
  ReportExportResult,
  ReportQuery,
  ReportResponse,
  SupportDemandReport,
} from "@/types"
import { request, USE_BACKEND } from "./http"

export const reportsApi = {
  async listCounselors(): Promise<{ counselorId: ID; fullName: string }[]> {
    if (USE_BACKEND) {
      return request<{ counselorId: ID; fullName: string }[]>("/reports/counselors")
    }
    const items = await mockCounselorApi.listCounselors()
    return items.map((c) => ({ counselorId: c.counselorId, fullName: c.fullName }))
  },

  async getReport(query: ReportQuery): Promise<ReportResponse> {
    if (USE_BACKEND && query.reportType === "SUPPORT_DEMAND") {
      const data = await request<SupportDemandReport>("/reports/support-demand", {
        query: {
          periodFrom: query.periodFrom,
          periodTo: query.periodTo,
        },
      })
      return { reportType: "SUPPORT_DEMAND", data }
    }

    if (USE_BACKEND && query.reportType === "APPOINTMENTS") {
      const data = await request<AppointmentsReport>("/reports/appointments", {
        query: {
          periodFrom: query.periodFrom,
          periodTo: query.periodTo,
          counselorId: query.counselorId,
        },
      })
      return { reportType: "APPOINTMENTS", data }
    }

    return mockCounselorApi.report(query)
  },

  async logExport(query: ReportQuery): Promise<ReportExportResult> {
    if (USE_BACKEND) {
      return request<ReportExportResult>("/reports/exports", {
        method: "POST",
        body: {
          reportType: query.reportType,
          periodFrom: query.periodFrom,
          periodTo: query.periodTo,
          format: "PDF",
        },
      })
    }

    const res = await mockCounselorApi.logExport(query)
    const user = useAuthStore.getState().user
    return {
      reportType: query.reportType,
      periodFrom: query.periodFrom,
      periodTo: query.periodTo,
      format: "PDF",
      exportedAt: res.loggedAt,
      exportedBy: user?.displayName ?? "Chuyên viên",
    }
  },
}
