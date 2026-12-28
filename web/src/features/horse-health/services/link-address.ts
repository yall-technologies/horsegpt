import "server-only";
import { headers } from "next/headers";

/** The full address of a link, on whatever address the member has the app open. */
export async function linkAddress(token: string) {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? ""}/api/care-share/${encodeURIComponent(token)}`;
}
