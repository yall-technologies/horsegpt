import { ImageResponse } from "next/og";
import { createElement } from "react";

const TITLE_MAX = 80;
const SUB_MAX = 120;
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const CACHE_SECONDS = 300;
const TEAL = "#0B6E66";
const CREAM = "#F8F4EA";
const INK = "#095751";
const MUTED = "#45504E";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const kind = (url.searchParams.get("kind") ?? "join").slice(0, TITLE_MAX);
  const title = (url.searchParams.get("title") ?? titleFor(kind)).slice(0, TITLE_MAX);
  const horse = (url.searchParams.get("horse") ?? "").slice(0, TITLE_MAX);
  const rider = (url.searchParams.get("rider") ?? "").slice(0, TITLE_MAX);
  const stat = (url.searchParams.get("stat") ?? "").slice(0, SUB_MAX);
  const handle = (url.searchParams.get("handle") ?? "").slice(0, TITLE_MAX);
  const sub = (url.searchParams.get("sub") ?? "Quiet Barn").slice(0, SUB_MAX);
  const line = [horse, rider, stat, handle ? `@${handle.replace(/^@/, "")}` : ""].filter(Boolean).join(" · ") || sub;
  return new ImageResponse(
    createElement("div", {
      style: {
        width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center",
        background: CREAM, padding: "72px",
      },
    },
    createElement("div", { style: { display: "flex", fontSize: 64, color: INK } }, title),
    createElement("div", { style: { display: "flex", marginTop: 24, fontSize: 32, color: TEAL } }, line),
    createElement("div", { style: { display: "flex", marginTop: 16, fontSize: 24, color: MUTED } }, sub)),
    { width: OG_WIDTH, height: OG_HEIGHT, headers: { "cache-control": `public, max-age=${CACHE_SECONDS}` } },
  );
}

function titleFor(kind: string): string {
  if (kind === "statbook") return "StatBook";
  if (kind === "stallion") return "StallionRow";
  if (kind === "showday") return "ShowDay";
  return "HorseGPT";
}
