import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { StarryBackground } from "@/components/common/starry-background";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Cổng chuyên viên", template: "%s | Cổng chuyên viên" },
  description: "Tiếp nhận SOS, theo dõi lịch hẹn và hồ sơ hỗ trợ sinh viên.",
};

export const viewport: Viewport = {
  themeColor: "#f0fcf8",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <StarryBackground />
        <div className="relative z-10 flex min-h-full flex-1 flex-col">{children}</div>
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              borderRadius: "12px",
              border: "1px solid var(--line)",
              background: "var(--card)",
              color: "var(--ink)",
              boxShadow: "var(--shadow-float)",
            },
          }}
        />
      </body>
    </html>
  );
}
