import "server-only";
import { db } from "@core/data/db";
import { liveNumbers } from "@core/policy/live";
import { parseAudience } from "@/lib/social-core";
import type { ExtrasSent } from "../domain/extras";
import { send, type Sent } from "./call";

export type PostDraft = {
  id: string; kind: "post" | "story"; state: "live" | "draft" | "scheduled"; body: string; audience: string; media: { path: string; alt: string }[]; page: string | null; quote: string | null;
  poll: string[]; pollDays: number; publishAt: string | null; place: string; whoComments: string; hideCounts: boolean; horse: string | null; profile: string | null; event: string | null; result: string | null; changing: boolean; extras: ExtrasSent;
};

/** A result, or else a show, goes on the post as a card. The database writes what the card says from the record itself. */
const shareOf = (p: PostDraft) => (p.changing ? null : p.result ? { share_kind: "result", share_ref: p.result } : p.event ? { share_kind: "event", share_ref: p.event } : null);

async function tag(post: string, rows: { tag_kind: string; tag_id: string | null }[]) {
  const wanted = rows.filter((r) => r.tag_id).map((r) => ({ post_id: post, ...r }));
  if (!wanted.length) return;
  const { sb } = await db();
  const { error } = await sb.from("post_tags").insert(wanted);
  if (error) console.error("post tags", error.message); // the post is up; a tag that can't be added is left off
}

/** Saves a post in one step and answers with where it stands: live, draft, scheduled, or waiting for a group admin. */
export async function writePost(p: PostDraft): Promise<Sent<string>> {
  const to = parseAudience(p.audience);
  if (!to) return { ok: false, error: "Pick who can see this post." };
  // The first photos stay on the post itself, where older screens look; the rest go beside it.
  const { post_files: first } = await liveNumbers(["post_files"]), top = p.media.slice(0, first), rest = p.media.slice(first);
  const extras = { ...p.extras, ...(rest.length > 0 && { more_media: rest.map((m) => m.path), more_alts: rest.map((m) => m.alt) }) };
  const r = await send<string>("post_write_more", { p: {
    id: p.id, kind: p.kind, state: p.state, body: p.body, audience: to.audience, ref: to.ref, page: p.page, quote: p.quote, media: top.map((m) => m.path), alts: top.map((m) => m.alt),
    poll: p.poll, poll_days: p.pollDays, publish_at: p.publishAt, place: p.place, who_comments: p.whoComments, hide_counts: p.hideCounts, ...shareOf(p), ...((p.changing || Object.keys(extras).length > 0) && { extras }),
  } }, p.kind === "story" ? "You've shared a lot of stories today. You can share more tomorrow." : "You've posted a lot today. You can post again tomorrow.");
  if (r.ok && !p.changing) await tag(p.id, [{ tag_kind: "animal", tag_id: p.horse }, { tag_kind: "profile", tag_id: p.profile }]);
  return r;
}
