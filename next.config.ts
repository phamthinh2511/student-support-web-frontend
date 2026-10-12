import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Ảnh minh họa trang đăng nhập (xuất từ Stitch).
    remotePatterns: [new URL("https://lh3.googleusercontent.com/aida-public/**")],
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
