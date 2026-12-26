import "server-only";
import { cache } from "react";
import { loadRows, type Loaded } from "@core/data/safe";
import { db } from "@core/data/db";
import { memberHandles } from "@/lib/data/handles";
import type { Audience } from "@/lib/social-core";
import type { WhoComments } from "@/lib/social-card";
import { ask } from "./call";

export type Person = { user_id: string; name: string; handle: string | null; friend: boolean; i_follow: boolean; favorite: boolean; bell: boolean; lists: string[] };
export async function myPeople(): Promise<Loaded<Person>> {
  const r = await ask<Omit<Person, "handle">>("my_people");
  const handles = await memberHandles(r.rows.map((p) => p.user_id));
  return { ...r, rows: r.rows.map((p) => ({ ...p, handle: handles.get(p.user_id) ?? null })) };
}

/** Whether somebody or a page I follow is a favorite, and whether I'm told when they post. */
export async function myFollow(kind: "member" | "profile", target: string): Promise<{ favorite: boolean; bell: boolean }> {
  const { sb, userId } = await db();
  const [star, bell] = await Promise.all([
    loadRows<{ id: string }>(sb.from("feed_choices").select("id").eq("choice", "favorite").eq("target_kind", kind).eq("target", target).limit(1)),
    loadRows<{ alerts: boolean }>(sb.from("follows").select("alerts").eq("follower", userId).eq("target_kind", kind).eq("target_id", target).limit(1)),
  ]);
  return { favorite: star.rows.length > 0, bell: bell.rows[0]?.alerts === true };
}

export type PeopleList = { id: string; name: string; is_inner: boolean };
export async function myLists(): Promise<Loaded<PeopleList>> {
  const { sb } = await db();
  return loadRows<PeopleList>(sb.from("social_lists").select("id,name,is_inner").order("is_inner", { ascending: false }).order("name"));
}

export type SocialPrefs = { audience: Extract<Audience, "everyone" | "followers" | "friends" | "only_me">; who_comments: WhoComments; hide_counts: boolean; play_next: boolean; break_minutes: number };
const START: SocialPrefs = { audience: "followers", who_comments: "everyone", hide_counts: false, play_next: false, break_minutes: 0 };
/** What new posts start with. */
export const mySocialPrefs = cache(async (): Promise<SocialPrefs> => {
  const { sb } = await db();
  const r = await loadRows<SocialPrefs>(sb.from("social_prefs").select("audience,who_comments,hide_counts,play_next,break_minutes").limit(1));
  return r.rows[0] ?? START;
});

export type FeedChoice = { choice: "snooze" | "hide" | "restrict" | "favorite" | "follow_topic" | "more_topic" | "less_topic"; target_kind: "member" | "profile" | "topic"; target: string; name: string; until: string | null };
export const myFeedChoices = () => ask<FeedChoice>("my_feed_choices");
