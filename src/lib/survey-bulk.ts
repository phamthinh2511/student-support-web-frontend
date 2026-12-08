// Dán nhanh bộ câu hỏi: mỗi dòng một câu, mọi câu dùng chung một thang trả lời.

export const DEFAULT_BULK_SCALE = "Không bao giờ = 0\nHiếm khi = 1\nThỉnh thoảng = 2\nThường xuyên = 3"

/** Tách câu hỏi, bỏ dòng trống và số thứ tự đầu dòng ("1.", "2)", "Câu 3:"). */
export function parseBulkQuestions(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:câu\s*)?\d+\s*[.):\-–]\s*/i, "").trim())
    .filter(Boolean)
}

/** Mỗi dòng "Nội dung = điểm". Trả về lỗi dạng chuỗi nếu sai. */
export function parseBulkScale(text: string): { text: string; score: number }[] | string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const options = []
  for (const line of lines) {
    const m = line.match(/^(.+?)\s*=\s*(\d+)$/)
    if (!m || !m[1].trim()) return `Dòng "${line}" phải có dạng "Nội dung = điểm" (điểm là số nguyên ≥ 0).`
    options.push({ text: m[1].trim(), score: Number(m[2]) })
  }
  if (options.length < 2) return "Thang trả lời cần ít nhất 2 lựa chọn."
  return options
}
