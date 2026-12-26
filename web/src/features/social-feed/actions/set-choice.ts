"use server";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const CHOICES = new Set(["not_for_me", "snooze", "hide", "restrict", "favorite", "follow_topic", "more_topic", "less_topic"]);
const DAYS = /^\d{1,3}$/;

/** What the member tells their feed: not for me, take a break from somebody, follow or see less of a tag. */
export async function setChoice(_: ActionResult, form: FormData): Promise<ActionResult> {
  const choice = field(form, "choice"), days = field(form, "days");
  if (!CHOICES.has(choice)) return STALE;
  const on = field(form, "on") !== "0";
  const r = await send("feed_choice_set", { p_choice: choice, p_kind: field(form, "kind"), p_target: field(form, "target"), p_on: on, p_days: DAYS.test(days) ? Number(days) : null });
  return told(r, field(form, "said") || (on ? "Done." : "Taken back."));
}
