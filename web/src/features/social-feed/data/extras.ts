import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { FeedPost } from "@/lib/social-card";
import type { Clip, Sticker, Tone } from "@/lib/social-more";
import { NO_EXTRAS, type Extras } from "../domain/extras";

type Row = { members_only: boolean; anonymous: boolean; made_with_ai: boolean; no_remix: boolean; recommends: boolean; topic: string | null; tone: Tone | null; clip: Clip | null; sticker: Sticker | null; lat: number | null; lng: number | null; listing_id: string | null; paid_with: string | null; paid_with_page: string | null };

/** What one of my posts carries, as the form shows it. An edit sends all of it again. */
export async function myExtras(p: FeedPost): Promise<Extras> {
  const { sb } = await db();
  const r = (await loadRows<Row>(sb.from("post_extras").select("members_only,anonymous,made_with_ai,no_remix,recommends,topic,tone,clip,sticker,lat,lng,listing_id,paid_with,paid_with_page").eq("post_id", p.id).limit(1))).rows[0];
  if (!r) return NO_EXTRAS;
  const { beside, sound_of: sound, live } = p.more, next = beside && "id" in beside ? beside : null;
  return {
    membersOnly: r.members_only, nameless: r.anonymous, madeWithAi: r.made_with_ai, noRemix: r.no_remix, recommends: r.recommends, topic: r.topic ?? "", tone: r.tone ?? "", listing: r.listing_id ?? "",
    paidWith: r.paid_with ?? "", paidPage: r.paid_with_page ?? "", sticker: r.sticker, spot: r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : null, clip: r.clip ?? {},
    soundOf: sound ? { id: sound.id, name: sound.author_name } : null, beside: next ? { id: next.id, name: next.author_name } : null, how: next?.how ?? "side", people: [],
    live: live ? { kind: live.kind, link: live.link ?? "", questions: live.questions, startsAt: live.starts_at } : null,
  };
}
