import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { send } from "../data/call";

const BATCH = 100;
const DAY_SECONDS = 86_400;
const Body = z.object({ posts: z.array(z.uuid()).min(1).max(BATCH), seconds: z.number().int().min(0).max(DAY_SECONDS).optional(), watched: z.boolean().optional(), finished: z.boolean().optional() });

/** POST /api/posts/seen: posts that were on the screen, or a video that was watched. */
export async function seenRoute(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Nothing to note." }, { status: 400 });
  const { posts, seconds = 0, watched = false, finished = false } = body.data;
  const r = await send("posts_seen", { p_posts: posts, p_seconds: seconds, p_watched: watched, p_finished: finished });
  return NextResponse.json({ ok: r.ok }, { status: r.ok ? 200 : 502 });
}
