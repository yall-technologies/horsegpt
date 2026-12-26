import "server-only";
import { db } from "@core/data/db";
import { getEventCard, getResultCard } from "@/lib/data/social";
import { parseAudience } from "@/lib/social-core";
import { send, type Sent } from "./call";

export type PostDraft = {
  id: string; kind: "post" | "story"; state: "live" | "draft" | "scheduled"; body: string; audience: string; media: { path: string; alt: string }[]; page: string | null; quote: string | null;
  poll: string[]; pollDays: number; publishAt: string | null; place: string; whoComments: string; hideCounts: boolean; horse: string | null; profile: string | null; event: string | null; result: string | null; changing: boolean;
};

type Share = { share_kind: string; share_ref: string; share_snapshot: Record<string, unknown> };
/** A result, or else an event, goes on the post as a card with the facts as they are today. */
async function shareOf(p: PostDraft): Promise<Share | null> {
  const result = p.result ? await getResultCard(p.result) : null;
  if (result) { const { id, ...facts } = result; return { share_kind: "result", share_ref: id, share_snapshot: facts }; }
  const event = p.event ? await getEventCard(p.event) : null;
  return event ? { share_kind: "event", share_ref: event.id, share_snapshot: { name: event.name, slug: event.slug, starts_on: event.starts_on } } : null;
}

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
  const share = p.changing ? null : await shareOf(p);
  const r = await send<string>("post_write", { p: {
    id: p.id, kind: p.kind, state: p.state, body: p.body, audience: to.audience, ref: to.ref, page: p.page, quote: p.quote, media: p.media.map((m) => m.path), alts: p.media.map((m) => m.alt),
    poll: p.poll, poll_days: p.pollDays, publish_at: p.publishAt, place: p.place, who_comments: p.whoComments, hide_counts: p.hideCounts, ...share,
  } }, p.kind === "story" ? "You've shared a lot of stories today. You can share more tomorrow." : "You've posted a lot today. You can post again tomorrow.");
  if (r.ok && !p.changing) await tag(p.id, [{ tag_kind: "animal", tag_id: p.horse }, { tag_kind: "profile", tag_id: p.profile }]);
  return r;
}
