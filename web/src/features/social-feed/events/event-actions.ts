"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { inviteToEvent, rsvp } from "./event-data";

export type EventState = { error?: string; done?: string };

// Going, interested or clear; invite a friend.
export async function eventAction(_: EventState, f: FormData): Promise<EventState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(f.get("event") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const what = String(f.get("do") ?? "");
  const friend = String(f.get("friend") ?? "");
  const r = what === "invite" ? (isUuid(friend) ? await inviteToEvent(id, friend) : null)
    : await rsvp(id, what === "going" || what === "interested" ? what : null);
  if (!r) return { error: "Pick a friend to invite." };
  if (!r.ok) return { error: r.error };
  revalidatePath(`/feed/event/${id}`);
  return { done: what === "invite" ? "Invite sent." : what === "clear" ? "Answer cleared." : "Saved." };
}
