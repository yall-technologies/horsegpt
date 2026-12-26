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

export type PeopleList = { id: string; name: string; is_inner: boolean };
export async function myLists(): Promise<Loaded<PeopleList>> {
  const { sb } = await db();
  return loadRows<PeopleList>(sb.from("social_lists").select("id,name,is_inner").order("is_inner", { ascending: false }).order("name"));
}

export type SocialPrefs = { audience: Extract<Audience, "everyone" | "followers" | "friends" | "only_me">; who_comments: WhoComments; hide_counts: boolean; play_next: boolean };
const START: SocialPrefs = { audience: "followers", who_comments: "everyone", hide_counts: false, play_next: false };
/** What new posts start with. */
export const mySocialPrefs = cache(async (): Promise<SocialPrefs> => {
  const { sb } = await db();
  const r = await loadRows<SocialPrefs>(sb.from("social_prefs").select("audience,who_comments,hide_counts,play_next").limit(1));
  return r.rows[0] ?? START;
});

export type FeedChoice = { choice: "snooze" | "hide" | "restrict" | "follow_topic" | "more_topic" | "less_topic"; target_kind: "member" | "profile" | "topic"; target: string; name: string; until: string | null };
export const myFeedChoices = () => ask<FeedChoice>("my_feed_choices");
