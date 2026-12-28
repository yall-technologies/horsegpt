import type { Audience, MediaKind, Reaction } from "@/lib/social-core";
import type { Clip, PostMore } from "@/lib/social-more";

// What a post's card carries beyond its words and pictures. The database sends the row; a screen reads the extras.
export type Poll = { options: string[]; ends_at: string | null; closed: boolean; mine: number | null; total: number; counts: number[] | null };
export type QuoteCard = { id: string; body: string | null; author_name: string; created_at: string; media: string[] | null; clip?: Clip; sound_path?: string } | { gone: true };
export type PostState = "live" | "draft" | "scheduled" | "waiting" | "archived" | "deleted";
export type WhoComments = "everyone" | "followers" | "friends" | "nobody";

export type PostExtras = {
  kind: "post" | "story"; state: PostState; publish_at: string | null; expires_at: string | null; highlight: string | null;
  pinned: boolean; edited_at: string | null; place: string | null; alts: string[]; topics: string[];
  who_comments: WhoComments; can_comment: boolean; hide_counts: boolean; circle_ref: string | null;
  page: { id: string; name: string; slug: string | null } | null; group: { id: string; name: string; slug: string; admin: boolean } | null;
  poll: Poll | null; saved: string | null; reposts: number; can_share: boolean; views: number | null; i_follow: boolean; friends: boolean; seen: boolean; nameless: boolean; more: PostMore;
};
export type ExtrasRow = Partial<{ [K in keyof PostExtras]: PostExtras[K] | null }> & { quote?: QuoteCard | null };

/** Fills in what an older or shorter row leaves out, so a card never has to ask. */
export function extrasOf(r: ExtrasRow): PostExtras {
  return {
    kind: r.kind ?? "post", state: r.state ?? "live", publish_at: r.publish_at ?? null, expires_at: r.expires_at ?? null, highlight: r.highlight ?? null,
    pinned: r.pinned ?? false, edited_at: r.edited_at ?? null, place: r.place ?? null, alts: r.alts ?? [], topics: r.topics ?? [],
    who_comments: r.who_comments ?? "everyone", can_comment: r.can_comment ?? false, hide_counts: r.hide_counts ?? false, circle_ref: r.circle_ref ?? null,
    page: r.page ?? null, group: r.group ?? null, poll: r.poll ?? null, saved: r.saved ?? null, reposts: r.reposts ?? 0,
    can_share: r.can_share ?? false, views: r.views ?? null, i_follow: r.i_follow ?? false, friends: r.friends ?? false, seen: r.seen ?? false,
    nameless: r.nameless ?? false, more: r.more ?? {},
  };
}

export type MediaItem = { path: string; kind: MediaKind; name: string; type?: string; url?: string | null };
export type Tag = { kind: "animal" | "profile" | "member" | "event"; id: string; name: string; slug?: string | null; handle?: string | null };
export type ResultCard = { id: string; horse_name: string | null; event_name: string; class_name: string | null; place: number | null; time_text: string | null; event_date: string | null };
export type EventCard = { id: string; name: string; slug: string | null; starts_on: string | null };
export type Quoted = { id: string; body: string; author_name: string; created_at: string; media: MediaItem[]; clip?: Clip; sound_path?: string; sound_url?: string | null } | { gone: true };

export type FeedPost = PostExtras & {
  id: string; author_id: string; author_name: string; author_handle: string | null; mine: boolean;
  body: string; media: MediaItem[]; audience: Audience; team_id: string | null; team_name: string | null; created_at: string;
  tags: Tag[]; result: ResultCard | null; event: EventCard | null; quote: Quoted | null;
  comment_count: number; reactions: Partial<Record<Reaction, number>>; my_reaction: Reaction | null;
  reason: string | null; // why it's in the feed: "You follow Cedar Draw Performance Horses"
  hidden: boolean; hidden_reason: string | null; // hidden by an admin; reason only for the author
};

export type PostRow = ExtrasRow & {
  id: string; author: string | null; author_name: string; mine: boolean; body: string | null;
  media: string[] | null; audience: Audience; team_profile_id: string | null; team_name: string | null; share_kind: string | null;
  share_ref: string | null; share_snapshot: Record<string, unknown> | null; created_at: string; comments: number;
  reactions: Record<string, number> | null; my_reaction: Reaction | null; tags: Tag[] | null; reason: string | null;
  hidden: boolean; hidden_reason: string | null;
};
