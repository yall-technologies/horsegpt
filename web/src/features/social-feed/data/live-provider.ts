import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

// Streaming straight from a phone goes through a paid video service (Cloudflare Stream). It stays off until its account is set up:
// no key, no button. LIVE_API_BASE points at a stand-in in tests.
const BASE = "https://api.cloudflare.com/client/v4", WAIT_MS = 10_000;
const Answer = z.object({ result: z.object({ uid: z.string(), webRTC: z.object({ url: z.url() }), webRTCPlayback: z.object({ url: z.url() }) }) });
const account = () => process.env.LIVE_ACCOUNT_ID ?? "";
const key = () => process.env.LIVE_API_TOKEN ?? "";
export const liveProviderReady = () => Boolean(account() && key());

const call = (path: string, method: string, body?: unknown) => fetch(`${process.env.LIVE_API_BASE || BASE}/accounts/${account()}/stream/live_inputs${path}`, {
  method, cache: "no-store", signal: AbortSignal.timeout(WAIT_MS), headers: { Authorization: `Bearer ${key()}`, "content-type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }),
});

export type NewStream = { id: string; sendTo: string; watch: string };
/** Opens a place for one camera or voice. "sendTo" is that person's alone; "watch" is for everybody who may see the post. */
export async function openStream(post: string): Promise<NewStream | null> {
  try {
    const r = await call("", "POST", { meta: { name: post }, recording: { mode: "off" } });
    const read = r.ok ? Answer.safeParse(await r.json()) : null;
    if (read?.success) return { id: read.data.result.uid, sendTo: read.data.result.webRTC.url, watch: read.data.result.webRTCPlayback.url };
    console.error("live service", r.status);
  } catch (e) { console.error("live service", e instanceof Error ? e.message : e); }
  return null;
}
/** Closes it, so nobody can send to it again. */
export async function closeStream(id: string): Promise<void> {
  await call(`/${encodeURIComponent(id)}`, "DELETE").catch((e: unknown) => console.error("live service close", e instanceof Error ? e.message : e));
}
/** The stream I opened on this post, if there is one. Nobody can read somebody else's. */
export async function myStream(post: string): Promise<string | null> {
  const { sb, userId } = await db();
  const r = await loadRows<{ stream_id: string | null }>(sb.from("post_people").select("stream_id").eq("post_id", post).eq("user_id", userId).not("stream_id", "is", null).limit(1));
  return r.rows[0]?.stream_id ?? null;
}
