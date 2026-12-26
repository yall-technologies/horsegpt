import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { send } from "../data/call";

const BATCH = 100;
const OPEN_MOST = 600;
const DAY_SECONDS = 86_400;
const Body = z.object({ posts: z.array(z.uuid()).max(BATCH), seconds: z.number().int().min(0).max(DAY_SECONDS).optional(), watched: z.boolean().optional(), finished: z.boolean().optional(), open: z.number().int().min(1).max(OPEN_MOST).optional() });

/** POST /api/posts/seen: posts that were on the screen, a video that was watched, or time the feed was open. */
export async function seenRoute(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success || (!body.data.posts.length && !body.data.open)) return NextResponse.json({ error: "Nothing to note." }, { status: 400 });
  const { posts, seconds = 0, watched = false, finished = false, open } = body.data;
  if (open) { const kept = await send("day_add", { p_seconds: open }); if (!posts.length) return NextResponse.json({ ok: kept.ok }, { status: kept.ok ? 200 : 502 }); }
  const r = await send("posts_seen", { p_posts: posts, p_seconds: seconds, p_watched: watched, p_finished: finished });
  return NextResponse.json({ ok: r.ok }, { status: r.ok ? 200 : 502 });
}
