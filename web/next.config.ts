import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // heic-convert (server-side HEIC to JPEG for the file reader) loads libheif at run time: keep it out of the bundle.
  serverExternalPackages: ["heic-convert"],
  // Old arena addresses open the one arena designer; saved designs kept their ids.
  async redirects() {
    return [
      { source: "/tools/arena/:id([0-9a-fA-F-]{36})", destination: "/arena/:id", permanent: false },
      { source: "/tools/arena/:rest*", destination: "/arena", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/.well-known/assetlinks.json",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
        ],
      },
    ];
  },
};
export default nextConfig;
