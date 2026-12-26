import { sharePicture } from "@/lib/share-picture";

const TITLE_MAX = 80;
const SUB_MAX = 120;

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
  return sharePicture({ title, line, sub });
}

function titleFor(kind: string): string {
  if (kind === "statbook") return "StatBook";
  if (kind === "stallion") return "StallionRow";
  if (kind === "showday") return "ShowDay";
  return "HorseGPT";
}
