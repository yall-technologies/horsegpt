"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import {
  clearHistory, clearNotInterested, dropTopic, notInterested, restrict, setPinnedFeeds, setTopic, snooze, topicDayChoices, unrestrict, unsnooze,
} from "./control-data";

// One action for every feed control (W33). Row security keeps each row the member's own.
export type ControlState = { error?: string; done?: string };
const FEEDS = new Set(["following", "for_you", "nearby", "friends", "favorites", "tags", "everyone"]);
const TOPIC = /^[a-z0-9_]{1,60}$/;

export async function controlAction(_: ControlState, f: FormData): Promise<ControlState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const what = String(f.get("do") ?? "");
  const target = String(f.get("target") ?? "");
  const topic = String(f.get("topic") ?? "").trim().replace(/^#/, "").toLowerCase();
  const id = isUuid(target) ? target : null;
  const r =
    what === "not_interested" && id ? await notInterested(id)
    : what === "snooze" && id ? await snooze(id)
    : what === "unsnooze" && id ? await unsnooze(id)
    : what === "restrict" && id ? await restrict(id)
    : what === "unrestrict" && id ? await unrestrict(id)
    : what === "clear_hidden" ? await clearNotInterested()
    : what === "clear_history" ? await clearHistory()
    : what === "pin_feeds" ? await setPinnedFeeds(f.getAll("feed").map(String).filter((k) => FEEDS.has(k)))
    : what === "drop_topic" && TOPIC.test(topic) ? await dropTopic(topic)
    : what === "topic" && TOPIC.test(topic) ? await setTopic(topic, f.get("pref") === "less" ? "less" : "more", await days(Number(f.get("days"))))
    : { ok: false as const, error: what === "topic" ? "Use letters, numbers and _ only." : "Reload the page and try again." };
  if (!r.ok) return { error: r.error };
  revalidatePath("/feed", "layout");
  revalidatePath("/settings/feed");
  return { done: DONE[what] ?? "Saved." };
}
const DONE: Record<string, string> = {
  not_interested: "Hidden. You'll see fewer posts like this.", snooze: "Snoozed. Their posts are out of your feeds for now.",
  restrict: "Restricted. Their new comments on your posts show only to them and you.",
};
async function days(d: number): Promise<number | null> {
  return (await topicDayChoices()).includes(d) ? d : null;
}
