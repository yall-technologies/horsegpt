import type { NextConfig } from "next";
import { MOVED_SCREENS } from "./src/core/config/moved-screens";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // heic-convert (server-side HEIC to JPEG for the file reader) loads libheif at run time: keep it out of the bundle.
  serverExternalPackages: ["heic-convert"],
  // Not permanent: browsers keep a permanent one for good, which would make an undo impossible.
  redirects: async () => Object.entries(MOVED_SCREENS).map(([source, destination]) => ({ source, destination, permanent: false })),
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
