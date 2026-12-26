"use server";
import { createHash } from "node:crypto";
import { getTz } from "@core/config/tz";
import { addDays, isYmd } from "@/lib/care-dates";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { headWords, say, tapId, text, type FormResult } from "../domain/form";
import { readSteps, stepFrom } from "../domain/log-lines";
import { after } from "../services/after";
import { BAD_DAY, PICK, dayOf, nobody, target } from "../data/log-target";

/** Each step's own id, worked out from the tap, so a list sent twice still saves once. */
const stepId = (tap: string, i: number) => (i ? createHash("sha256").update(`${tap}:${i}`).digest("hex").slice(0, HEX).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : tap);
const HEX = 32;
/** Twenty steps written out in full still fit. */
const LONGEST_LIST = 10_000;

/** One kind of care, or every step of a saved list. */
export async function logCareAction(_: FormResult, f: FormData): Promise<FormResult> {
  const t = target(f), day = await dayOf(f), tap = tapId(f), steps = readSteps(text(f, "steps", LONGEST_LIST)), tz = await getTz();
  if (nobody(t)) return say(false, PICK);
  if (!day) return say(false, BAD_DAY);
  const one = stepFrom(f, WIDE.holdDays);
  if (typeof one === "string" && !steps.length) return say(false, one);
  const due = text(f, "next_due_on"), all = steps.length ? steps : [one as Exclude<typeof one, string>];
  if (due && (!isYmd(due) || due <= day)) return say(false, "The next due day has to come after the day it was given.");
  let n = 0;
  for (const [i, s] of all.entries()) {
    const r = await change<number>("stock_care_add", { ...t, p: { ...s, given_on: day, next_due_on: due || (s.nextDays ? addDays(day, s.nextDays) : null), hold_days: s.holdDays ?? null, lot_number: text(f, "lot_number", TEXT.word), given_by: text(f, "given_by"), notes: text(f, "notes", TEXT.body), tz },
      p_ref: stepId(tap, i) });
    if (!r.ok) return say(false, n ? `${r.error} The steps before it were saved.` : r.error);
    n = Math.max(n, r.id);
  }
  return after({ ok: true, id: n }, n ? `Saved for ${headWords(n)}.` : "That was already saved.", all.map((_s, i) => stepId(tap, i)).join());
}
