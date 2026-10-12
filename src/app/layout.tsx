import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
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
  themeColor: "#f9f9ff",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
