"use server";
import { isState } from "@core/config/states";
import { day, num, pick, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { FEDERAL, FIELD, keysOf, WORK_KIND } from "../config/limits";
import { adminDoor } from "../services/admin-door";

const HOURS = ["week_after", "day_after", "double_after"] as const;
/** Adds an overtime rule or changes one. Open pay runs use it when they are worked out again. */
export async function savePayRule(_: FormResult, f: FormData): Promise<FormResult> {
  const state = text(f, "state"), kind = pick(f, "work_kind", keysOf(WORK_KIND)), from = day(f, "starts_on"), times = num(f, "times"), twice = num(f, "double_times"), checked = day(f, "checked_on");
  if (state !== FEDERAL && !isState(state)) return say(false, "Pick the state.");
  if (!kind || !from) return say(false, "Pick the kind of work and the day the rule starts.");
  if (HOURS.some((k) => typedButBad(f, k, num(f, k))) || !times || !twice) return say(false, "Type the hours and the times as numbers.");
  if (!text(f, "source_name") || !text(f, "source_url").startsWith("https://")) return say(false, "Type where the rule comes from, with a link that starts with https.");
  return adminDoor("admin_crew_pay_rule", f, {
    state, work_kind: kind, starts_on: from, ...Object.fromEntries(HOURS.map((k) => [k, num(f, k) || null])), seventh_day: ticked(f, "seventh_day"), times, double_times: twice, note: words(f, "note", FIELD.answer),
    source_name: text(f, "source_name"), source_url: text(f, "source_url", FIELD.answer), checked_on: checked, active: ticked(f, "active"),
  });
}
