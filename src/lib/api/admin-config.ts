// API cấu hình vận hành và giờ phục vụ (/admin/config).

import { request, USE_BACKEND } from "./http"
import { mockAdminApi } from "@/mocks"
import type { AdminConfigView, UpdateConfigRequest } from "@/types"

export const ADMIN_CONFIG_QUERY_KEY = ["admin", "config"] as const

export const adminConfigApi = {
  async getConfig(): Promise<AdminConfigView> {
    if (USE_BACKEND) {
      return request<AdminConfigView>("/admin/config")
    }
    return mockAdminApi.getConfig()
  },

  async updateConfig(body: UpdateConfigRequest): Promise<AdminConfigView> {
    if (USE_BACKEND) {
      return request<AdminConfigView>("/admin/config", {
        method: "PUT",
        body,
      })
    }
    return mockAdminApi.updateConfig(body)
  },
}
