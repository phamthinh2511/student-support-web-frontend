import type { Metadata } from "next"
import { AdminHeader, AdminSidebar } from "@/components/admin/admin-nav"
import { AdminProviders } from "@/components/admin/admin-providers"

export const metadata: Metadata = {
  title: { default: "Quản trị hệ thống", template: "%s | Quản trị hệ thống" },
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-float focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Bỏ qua tới nội dung chính
      </a>
      <AdminHeader />
      <div className="flex min-h-[calc(100dvh-4rem)] flex-1 flex-col md:flex-row">
        <AdminSidebar />
        {/* Đích của skip link: chỉ nhận focus bằng script, không cần vòng focus. */}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 focus:outline-none md:px-8 md:py-7">
          <div className="mx-auto w-full max-w-[1200px]">
            <AdminProviders>{children}</AdminProviders>
          </div>
        </main>
      </div>
    </>
  )
}
