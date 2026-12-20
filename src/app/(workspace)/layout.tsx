import { AppHeader, ShiftHandoverBanner } from "@/components/workspace/app-header"
import { Sidebar } from "@/components/workspace/sidebar"
import { SosSyncErrorBanner } from "@/components/workspace/sos/sos-sync-error-banner"
import { UrgentSosBanner } from "@/components/workspace/sos/urgent-sos-banner"
import { WorkspaceProviders } from "@/components/workspace/workspace-providers"

export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <WorkspaceProviders>
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-float focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Bỏ qua tới nội dung chính
      </a>
      <AppHeader />
      <div className="flex min-h-[calc(100svh-4rem)] flex-1 flex-col md:flex-row">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <ShiftHandoverBanner />
          <SosSyncErrorBanner />
          <UrgentSosBanner />
          {/* Đích của skip link: chỉ nhận focus bằng script, không cần vòng focus. */}
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 focus:outline-none md:px-6 xl:px-10">
            <div className="mx-auto w-full max-w-[1280px]">{children}</div>
          </main>
        </div>
      </div>
    </WorkspaceProviders>
  )
}
