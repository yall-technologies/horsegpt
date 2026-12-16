import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // Sentry 11 loads @sentry/server-runtime-injection (and its deps) at runtime via a dynamic
  // import that Next's file tracing can't see; without it Vercel logs "Channel-based integrations
  // will not record spans" on every request. Ship the packages with every server route.
  outputFileTracingIncludes: {
    "/**/*": [
      "./node_modules/@sentry/server-runtime-injection/**/*",
      "./node_modules/@sentry/server-utils/**/*",
      "./node_modules/@sentry/core/**/*",
    ],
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
