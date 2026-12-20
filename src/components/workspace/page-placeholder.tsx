import Link from "next/link"

/** Trang chưa xây: giữ route hợp lệ để điều hướng không lỗi. */
export function PagePlaceholder({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.01em] text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.45)] print:text-ink print:drop-shadow-none md:text-[32px] md:leading-10">{title}</h1>
      <div className="max-w-prose rounded-xl border border-line bg-card p-5 shadow-card">
        <p className="text-muted-foreground">Màn hình này đang được xây dựng.</p>
        <Link href="/" className="mt-3 inline-flex min-h-9 items-center rounded-md text-sm font-medium text-primary hover:underline">
          Về bàn làm việc
        </Link>
      </div>
    </div>
  )
}
