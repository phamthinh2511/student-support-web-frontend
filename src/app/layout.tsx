import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Space_Grotesk, Space_Mono } from "next/font/google";
import "./globals.css";

const bodyFont = Be_Vietnam_Pro({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const displayFont = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const labelFont = Space_Mono({
  variable: "--font-label",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Cổng chuyên viên", template: "%s | Cổng chuyên viên" },
  description: "Tiếp nhận SOS, theo dõi lịch hẹn và hồ sơ hỗ trợ sinh viên.",
};

export const viewport: Viewport = {
  themeColor: "#fcf9f4",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${bodyFont.variable} ${displayFont.variable} ${labelFont.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
