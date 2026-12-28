"use server";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { forMany, isUuid, say, tapId, text, whole, type FormResult } from "../domain/form";
import { after } from "../services/after";
import { BAD_DAY, PICK, dayOf, nobody, target } from "../data/log-target";

export async function logUseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const t = target(f), day = await dayOf(f), runs = whole(f, "runs", 1, WIDE.runs), tap = tapId(f), event = text(f, "event", TEXT.title);
  if (nobody(t)) return say(false, PICK);
  if (!day) return say(false, BAD_DAY);
  if (!runs) return say(false, `Runs is a number from 1 to ${WIDE.runs}.`);
  const r = await change<number>("stock_use_add", { ...t, p: { used_on: day, runs, what: text(f, "what", TEXT.name), notes: text(f, "notes", TEXT.note), event_id: isUuid(event) ? event : null, event_name: isUuid(event) ? null : text(f, "event_name", TEXT.title) }, p_ref: tap });
  return after(r, (n) => (n ? `Logged ${runs} ${runs === 1 ? "run" : "runs"}${forMany(n)}.` : "That was already saved."), tap);
}
