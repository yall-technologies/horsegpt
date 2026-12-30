import type { NextConfig } from "next";

// GitHub's build job sets this: its types job runs the same check beside it. The live build on Vercel never skips it.
const typesCheckedBeside = process.env.TYPES_CHECKED_BESIDE === "1" && process.env.GITHUB_ACTIONS === "true" && !process.env.VERCEL;

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: typesCheckedBeside },
  poweredByHeader: false,
  images: { unoptimized: true },
  // heic-convert (server-side HEIC to JPEG for the file reader) loads libheif at run time: keep it out of the bundle.
  serverExternalPackages: ["heic-convert"],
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
