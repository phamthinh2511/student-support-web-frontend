import { AppHeader } from "@/components/workspace/app-header"
import { Sidebar } from "@/components/workspace/sidebar"
import { WorkspaceProviders } from "@/components/workspace/workspace-providers"

export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <WorkspaceProviders>
      <a
        href="#main"
        className="nb-border nb-label sr-only bg-canary px-4 py-2 text-xs focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Bỏ qua tới nội dung chính
      </a>
      <AppHeader />
      <div className="flex min-h-[calc(100dvh-4rem)] flex-1 flex-col md:flex-row">
        <Sidebar />
        {/* Đích của skip link: chỉ nhận focus bằng script, không cần vòng focus. */}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 focus:outline-none md:p-6 xl:p-10">
          {children}
        </main>
      </div>
    </WorkspaceProviders>
  )
}
