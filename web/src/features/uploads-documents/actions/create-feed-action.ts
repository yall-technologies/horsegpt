"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createFeed } from "../services/create-feed";
import { str } from "../domain/connect-actions-shared";
import { FIELD } from "../config/limits";

// ---- calendar link ----
export type FeedResult = { ok: boolean; message: string; url?: string } | null;

export async function createFeedAction(_: FeedResult, f: FormData): Promise<FeedResult> {
  const r = await createFeed(str(f, "label", FIELD.label) || "My calendar app");
  if (!r.ok) return { ok: false, message: r.error };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "horsegpt.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("127.") || host.startsWith("localhost") ? "http" : "https");
  revalidatePath("/connect");
  return { ok: true, message: "Your calendar link is ready. Copy it now: for your safety it's only shown once.", url: `${proto}://${host}/api/calendar-feed/${r.token}.ics` };
}
