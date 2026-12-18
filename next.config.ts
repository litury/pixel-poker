import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  output: "standalone",
  experimental: { cpus: 1 },
  async rewrites() {
    const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:8790";
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
};

export default nextConfig;
