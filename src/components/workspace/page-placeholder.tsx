import Link from "next/link"

/** Trang chưa xây: giữ route hợp lệ để điều hướng không lỗi. */
export function PagePlaceholder({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      <div className="nb-border-lg nb-shadow-lg max-w-prose bg-card p-5">
        <p>Màn hình này đang được xây dựng.</p>
        <Link href="/" className="mt-3 inline-block font-semibold underline decoration-2 underline-offset-4 hover:bg-canary ">
          Về trang tổng quan
        </Link>
      </div>
    </div>
  )
}
