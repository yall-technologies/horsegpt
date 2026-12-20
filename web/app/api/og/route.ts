import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const title = (url.searchParams.get("title") ?? "HorseGPT").slice(0, 80);
  const sub = (url.searchParams.get("sub") ?? "Quiet Barn").slice(0, 120);
  const svg = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#F8F4EA"/>
    <rect x="48" y="48" width="1104" height="534" fill="#FFFFFF" stroke="#E6E1D5"/>
    <text x="96" y="280" font-size="64" fill="#095751" font-family="sans-serif">${escapeXml(title)}</text>
    <text x="96" y="360" font-size="32" fill="#45504E" font-family="sans-serif">${escapeXml(sub)}</text>
  </svg>`;
  return new NextResponse(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=300" } });
}

function escapeXml(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
