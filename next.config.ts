import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  output: "standalone",
  experimental: { cpus: 1 },
  async headers() {
    return ["/pixel/:path*", "/voice/:path*"].map(source=>({
      source,
      headers:[{key:"Cache-Control",value:"public, max-age=86400, stale-while-revalidate=604800"}],
    }));
  },
  async rewrites() {
    const api = process.env.INTERNAL_API_URL ?? "http://127.0.0.1:8790";
    return [{ source: "/api/:path*", destination: api + "/api/:path*" }];
  },
};

export default nextConfig;
