import { NextResponse } from "next/server";

const CACHE = 300;

export async function GET() {
  const pkg = (process.env.ANDROID_PACKAGE_NAME ?? "").trim();
  const sha = (process.env.ANDROID_CERT_SHA256 ?? "").trim();
  const body = pkg && sha
    ? [{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: [sha] },
    }]
    : [];
  return NextResponse.json(body, {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${CACHE}` },
  });
}
