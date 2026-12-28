import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readLiveFlag } from "@core/policy/live-flag";
import { parseLinks } from "@features/uploads-documents";
import { saveLinks } from "@features/uploads-documents/server";
import { isAudience } from "@/lib/social-core";
import { send } from "../data/call";
import { writePost } from "../data/write-post";
import { feedSwitches } from "../data/switches";
import { ExtrasShape } from "../domain/extras-shape";

const PATH_MAX = 400;
const TEXT_MAX = 5000;
const ALT_MAX = 300;
const LINE_MAX = 80;
const MANY = 100;
const id = z.uuid().nullable();
const Draft = z.object({
  id: z.uuid(), kind: z.enum(["post", "story"]), state: z.enum(["live", "draft", "scheduled"]), body: z.string().max(TEXT_MAX), audience: z.string().refine(isAudience),
  media: z.array(z.object({ path: z.string().max(PATH_MAX), alt: z.string().max(ALT_MAX) })).max(MANY), page: id, quote: id, poll: z.array(z.string().max(LINE_MAX)).max(MANY), pollDays: z.number().int().min(1),
  publishAt: z.iso.datetime().nullable(), place: z.string().max(LINE_MAX), whoComments: z.enum(["everyone", "followers", "friends", "nobody"]), hideCounts: z.boolean(),
  horse: id, profile: id, event: id, result: id, run: z.string().max(PATH_MAX).nullable(), links: z.array(z.unknown()).max(MANY), changing: z.boolean(), set: id.optional(), extras: ExtrasShape,
});
const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
const VIDEO = /\.(mp4|mov|m4v|webm)$/i;

/** What the results app does with a video of a run; handed in by the route, so this app doesn't depend on it. */
export type RunDoor<R> = { find: (token: string) => Promise<R | null>; add: (post: string, run: R) => Promise<string | null> };

/** POST /api/posts: a new post or story, or a change to one. Its photos are already in the member's own folder. */
export async function postRoute<R>(req: Request, userId: string, runs: RunDoor<R>) {
  const read = Draft.safeParse(await req.json().catch(() => null));
  if (!read.success) return no("Reload the page and try again.");
  const { run: token, links, set, ...draft } = read.data;
  const on = await feedSwitches();
  if (!(await readLiveFlag("app_social_feed")) || (draft.kind === "story" && !on.stories) || (draft.page && !on.pagePosts) || (draft.state === "scheduled" && !on.schedule)) return no("That's switched off right now. Nothing was posted.", 503);
  const run = token ? await runs.find(token) : null;
  if (token && !run) return no("We can't find that run any more. Open the show again and pick it.");
  if (run && !draft.media.some((m) => VIDEO.test(m.path))) return no("Add a video of the run first.");
  const made = await writePost({ ...draft, body: draft.body.trim() });
  if (!made.ok) return no(made.error);
  if (set) await send("set_put", { p_set: set, p_post: draft.id, p_on: true }); // the post is up; it can be put in by hand if this didn't go through
  if (run) {
    const problem = await runs.add(draft.id, run);
    if (problem) { await send("post_do", { p_post: draft.id, p_what: "delete" }); return no(problem); }
  }
  // Every horse, farm, business or animal tagged (the first horse and page also show on the post itself).
  const tagged = parseLinks(JSON.stringify(links));
  if (tagged.length) await saveLinks("feed_post", draft.id, tagged);
  const shelf = { draft: "/feed/mine?show=drafts", scheduled: "/feed/mine?show=scheduled" }[made.data];
  return NextResponse.json({ id: draft.id, next: token ? `/results/run/${token}` : draft.kind === "story" ? `/feed/stories/${draft.page ?? userId}` : shelf ?? `/feed/${draft.id}` });
}
