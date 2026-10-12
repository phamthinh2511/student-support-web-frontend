import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/workspace/page-placeholder"

export const metadata: Metadata = { title: "Đăng nhập" }

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8">
      <PagePlaceholder title="Đăng nhập" />
    </main>
  )
}
