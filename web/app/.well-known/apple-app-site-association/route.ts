import { NextResponse } from "next/server";

export async function GET() {
  const team = (process.env.APPLE_TEAM_ID ?? "").trim();
  const bundle = (process.env.IOS_BUNDLE_ID ?? "").trim();
  const details = team && bundle
    ? [{ appID: `${team}.${bundle}`, paths: ["/join/*", "/horses/*", "/results/*", "/events/*"] }]
    : [];
  return NextResponse.json({ applinks: { apps: [], details } }, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=300" },
  });
}
