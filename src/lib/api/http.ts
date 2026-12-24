// =====================================================================
// HTTP client cho SE100-Backend (Spring Boot, /api/v1).
// - BE bọc mọi response: { code, message, data }. Client trả thẳng `data`.
// - Lỗi được chuẩn hóa về ApiError để màn hình dùng chung với mock.
// - Access token gắn header Bearer; gặp 401 thì làm mới bằng refresh token
//   (một lần, dùng chung cho các request đang chờ) rồi gửi lại.
// =====================================================================

import { resetSessionStores, useAuthStore } from "@/stores"
import type { ApiError, ApiErrorCode } from "@/types"

/** Ví dụ: http://localhost:8080/api/v1. Để trống = chạy hoàn toàn bằng mock. */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "")

/** Có nối BE thật không. Màn hình chưa có API phía BE vẫn dùng mock. */
export const USE_BACKEND = API_BASE_URL !== ""

/** Body chuẩn của SE100-Backend (ApiResponse<T>). */
interface Envelope<T> {
  code: number
  message?: string
  data?: T
}

/** Mã lỗi nghiệp vụ của BE (ErrorCode.java) cần xử lý riêng. */
const BACKEND_CODE: Record<number, ApiErrorCode> = {
  1002: "UNAUTHENTICATED",
  1003: "FORBIDDEN",
  1004: "VALIDATION_ERROR",
  1005: "UNAUTHENTICATED",
  1006: "FORBIDDEN",
  1007: "UNAUTHENTICATED",
  1011: "VERSION_CONFLICT",
  2001: "NOT_FOUND",
  2002: "VALIDATION_ERROR",
  2006: "ACCOUNT_LOCKED",
  2007: "ACCOUNT_LOCKED",
  4001: "VERSION_CONFLICT",
  4002: "NOT_FOUND",
  4003: "VALIDATION_ERROR",
  4004: "VALIDATION_ERROR",
  4005: "VERSION_CONFLICT",
  4006: "NOT_FOUND",
  4007: "VERSION_CONFLICT",
  4008: "VALIDATION_ERROR",
  4009: "FORBIDDEN",
  4010: "VALIDATION_ERROR",
  4011: "FORBIDDEN",
  4012: "VALIDATION_ERROR",
  5001: "NOT_FOUND",
  5002: "VERSION_CONFLICT",
  5003: "VALIDATION_ERROR",
  5004: "CLOSE_PRECONDITION_FAILED",
  5005: "ALREADY_ACKNOWLEDGED",
  5006: "VALIDATION_ERROR",
  5007: "NOT_FOUND",
  5008: "FORBIDDEN",
  5009: "VERSION_CONFLICT",
  5013: "NOT_FOUND",
  5014: "VALIDATION_ERROR",
  5015: "VERSION_CONFLICT",
  5016: "VALIDATION_ERROR",
  6001: "NOT_FOUND",
  6002: "VERSION_CONFLICT",
  6003: "VALIDATION_ERROR",
  6004: "VERSION_CONFLICT",
  6005: "FORBIDDEN",
  6006: "NOT_FOUND",
  6007: "VALIDATION_ERROR",
  6008: "VALIDATION_ERROR",
  6009: "VALIDATION_ERROR",
  6010: "NOT_FOUND",
  6012: "FORBIDDEN",
  6013: "VALIDATION_ERROR",
  6014: "VALIDATION_ERROR",
  7001: "VALIDATION_ERROR",
  7002: "VALIDATION_ERROR",
  7003: "VALIDATION_ERROR",
  8001: "VALIDATION_ERROR",
  8002: "VERSION_CONFLICT",
  8003: "VALIDATION_ERROR",
}

function byHttpStatus(status: number): ApiErrorCode {
  if (status === 401) return "UNAUTHENTICATED"
  if (status === 403) return "FORBIDDEN"
  if (status === 404) return "NOT_FOUND"
  if (status === 409) return "VERSION_CONFLICT"
  if (status >= 400 && status < 500) return "VALIDATION_ERROR"
  return "INTERNAL_ERROR"
}

function toApiError(status: number, body: Envelope<unknown> | null): ApiError {
  const backendCode = body?.code
  const error: ApiError = {
    code: (backendCode !== undefined && BACKEND_CODE[backendCode]) || byHttpStatus(status),
    message: body?.message || "Máy chủ gặp lỗi. Thử lại sau ít phút.",
    details: { httpStatus: status, backendCode },
  }
  // Lỗi @Valid: data là { field: message }.
  if (backendCode === 1004 && body?.data && typeof body.data === "object") {
    error.fieldErrors = Object.fromEntries(Object.entries(body.data as Record<string, string>).map(([k, v]) => [k, [v]]))
  }
  return error
}

const NETWORK_ERROR: ApiError = {
  code: "INTERNAL_ERROR",
  message: "Không kết nối được máy chủ. Kiểm tra mạng hoặc thử lại sau.",
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  /** Không gắn token và không tự làm mới (đăng nhập, làm mới, đăng xuất). */
  anonymous?: boolean
}

function buildUrl(path: string, query?: RequestOptions["query"]) {
  const url = new URL(API_BASE_URL + path)
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v))
  }
  return url.toString()
}

async function send<T>(path: string, opts: RequestOptions, token: string | null): Promise<{ status: number; body: Envelope<T> | null }> {
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    })
  } catch {
    throw NETWORK_ERROR
  }
  const text = await res.text()
  let body: Envelope<T> | null = null
  try {
    body = text ? (JSON.parse(text) as Envelope<T>) : null
  } catch {
    body = null
  }
  return { status: res.status, body }
}

// ----------------------------- Làm mới phiên -------------------------

export interface TokenPayload {
  accessToken: string
  refreshToken: string
  /** Giây. */
  expiresIn: number
}

export const expiryFrom = (expiresIn: number) => new Date(Date.now() + expiresIn * 1000).toISOString()

let refreshing: Promise<string | null> | null = null

/** POST /auth/refresh. Trả access token mới, hoặc null nếu phiên đã hết hẳn. */
function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    const refreshToken = useAuthStore.getState().tokens?.refreshToken
    if (!refreshToken) return null
    const { status, body } = await send<TokenPayload>("/auth/refresh", { method: "POST", body: { refreshToken } }, null).catch(() => ({
      status: 0,
      body: null,
    }))
    if (status !== 200 || !body?.data) return null
    const t = body.data
    useAuthStore.getState().setTokens({ accessToken: t.accessToken, refreshToken: t.refreshToken }, expiryFrom(t.expiresIn))
    return t.accessToken
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

/**
 * Chạy bước đăng nhập lại sau khi đổi mật khẩu. BE từ chối token cũ ngay, nên request nền gặp 401 trong lúc này
 * phải chờ token mới thay vì coi là mất phiên.
 */
export async function renewSession(signInAgain: () => Promise<unknown>): Promise<void> {
  const renewal = signInAgain()
  const current = renewal
    .then(
      () => useAuthStore.getState().tokens?.accessToken ?? null,
      () => null,
    )
    .finally(() => {
      if (refreshing === current) refreshing = null
    })
  refreshing = current
  await renewal
}

/** Phiên hết hạn hẳn: xóa dữ liệu phiên. Provider của từng khu thấy trạng thái "unauthenticated" và đưa về /login. */
function expireSession() {
  resetSessionStores()
}

// ----------------------------- Request -------------------------------

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const token = opts.anonymous ? null : (useAuthStore.getState().tokens?.accessToken ?? null)
  let { status, body } = await send<T>(path, opts, token)

  if (status === 401 && !opts.anonymous) {
    const fresh = await refreshAccessToken()
    if (!fresh) {
      expireSession()
      throw toApiError(status, body)
    }
    ;({ status, body } = await send<T>(path, opts, fresh))
  }

  if (status < 200 || status >= 300) throw toApiError(status, body)
  return body?.data as T
}

/** Chuyển đường dẫn ảnh tương đối (/api/v1/...) thành URL đầy đủ theo origin của API_BASE_URL. */
export function resolveMediaUrl(path?: string | null): string | null {
  if (!path) return null
  if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("blob:")) return path
  if (!API_BASE_URL) return path
  try {
    const origin = new URL(API_BASE_URL).origin
    return path.startsWith("/") ? `${origin}${path}` : `${origin}/${path}`
  } catch {
    const base = API_BASE_URL.replace(/\/api\/v1$/i, "")
    return path.startsWith("/") ? `${base}${path}` : `${base}/${path}`
  }
}

async function sendFormData<T>(path: string, formData: FormData, token: string | null): Promise<{ status: number; body: Envelope<T> | null }> {
  let res: Response
  try {
    res = await fetch(buildUrl(path), {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
      cache: "no-store",
    })
  } catch {
    throw NETWORK_ERROR
  }
  const text = await res.text()
  let body: Envelope<T> | null = null
  try {
    body = text ? (JSON.parse(text) as Envelope<T>) : null
  } catch {
    body = null
  }
  return { status: res.status, body }
}

export async function requestFormData<T>(path: string, formData: FormData): Promise<T> {
  const token = useAuthStore.getState().tokens?.accessToken ?? null
  let { status, body } = await sendFormData<T>(path, formData, token)

  if (status === 401) {
    const fresh = await refreshAccessToken()
    if (!fresh) {
      expireSession()
      throw toApiError(status, body)
    }
    ;({ status, body } = await sendFormData<T>(path, formData, fresh))
  }

  if (status < 200 || status >= 300) throw toApiError(status, body)
  return body?.data as T
}

/** Trang BE: { content, page, size, totalElements, totalPages }. */
export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
