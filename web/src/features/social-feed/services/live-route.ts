import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { postsChanged } from "../data/form";
import { send } from "../data/call";
import { closeStream, myStream, openStream } from "../data/live-provider";
import { keepStream } from "../data/live-stream";
import { moreSwitches } from "../data/more-switches";

const PATH_MAX = 400, LONGEST = 360_000;
const Body = z.discriminatedUnion("what", [
  z.object({ what: z.literal("open"), post: z.uuid() }), z.object({ what: z.literal("start"), post: z.uuid() }), z.object({ what: z.literal("end"), post: z.uuid() }), z.object({ what: z.literal("leave"), post: z.uuid() }),
  z.object({ what: z.literal("replay"), post: z.uuid(), path: z.string().max(PATH_MAX), seconds: z.number().int().min(0).max(LONGEST) }),
]);
const no = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** POST /api/posts/live: opens a phone's stream, starts and ends the live, and keeps its replay. */
export async function liveRoute(req: Request) {
  const read = Body.safeParse(await req.json().catch(() => null));
  if (!read.success) return no("Reload the page and try again.");
  const b = read.data;
  if (b.what === "open") {
    if (!(await moreSwitches()).phone) return no("Live from your phone is switched off right now.", 503);
    const before = await myStream(b.post), s = await openStream(b.post);
    if (!s) return no("The video service didn't answer. Try again in a minute.", 502);
    const kept = await keepStream(b.post, s);
    if (!kept.ok) { await closeStream(s.id); return no(kept.error); }
    if (before) await closeStream(before); // a second try from the same phone leaves nothing open behind it
    return NextResponse.json({ stream: s.id, sendTo: s.sendTo });
  }
  if (b.what === "end" || b.what === "leave") {
    const mine = await myStream(b.post);
    if (mine) await closeStream(mine);
    if (b.what === "leave") {
      const gone = await keepStream(b.post, null);
      return gone.ok ? NextResponse.json({ ok: true }) : no(gone.error);
    }
  }
  const r = b.what === "replay" ? await send<string | null>("live_replay_set", { p_post: b.post, p_path: b.path, p_seconds: b.seconds }) : await send<string | null>("live_do", { p_post: b.post, p_what: b.what });
  if (!r.ok) return no(r.error);
  postsChanged();
  return NextResponse.json({ ok: true, waiting: r.data === "waiting" });
}
