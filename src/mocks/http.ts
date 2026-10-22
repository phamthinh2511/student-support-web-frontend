import type { ApiError } from "@/types"

/** Giả lập độ trễ mạng; clone để component không sửa trực tiếp "database". */
export const delay = <T,>(value: T, ms = 300) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(structuredClone(value)), ms))

export const fail = (error: ApiError, ms = 300) => new Promise<never>((_, reject) => setTimeout(() => reject(error), ms))
