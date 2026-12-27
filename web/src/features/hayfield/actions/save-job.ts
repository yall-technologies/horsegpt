"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, num, pick, say, text, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, JOB_KIND, keysOf } from "../config/limits";
import { costToMoney } from "../services/cost-to-money";

/** Plans a job on a field or writes down one that is done. A cost goes to Money, where only people with the money right see it. */
export async function saveJob(_: FormResult, f: FormData): Promise<FormResult> {
  const field = id(f, "field_id"), kind = pick(f, "kind", keysOf(JOB_KIND)), on = day(f, "on"), done = f.get("when") === "done";
  if (!field || !kind) return say(false, LOST);
  if (!on) return say(false, done ? "Pick the day it was done." : "Pick the day it's planned for.");
  const keepOff = day(f, "keep_off_until"), wait = day(f, "hay_wait_until"), amount = num(f, "amount"), cost = cents(f, "cost");
  if (typedButBad(f, "amount", amount) || typedButBad(f, "cost", cost)) return say(false, "Type the amount and the cost as numbers.");
  if ((keepOff && keepOff < on) || (wait && wait < on)) return say(false, "The keep-off and cutting days can't be before the job.");
  const title = text(f, "title", FIELD.title) || JOB_KIND[kind];
  const r = await saveRow("hayfield_jobs", null, {
    field_id: field, kind, title, planned_on: done ? null : on, done_on: done ? on : null, keep_off_until: keepOff, hay_wait_until: wait, amount,
    product: words(f, "product", FIELD.title), label_number: words(f, "label_number", FIELD.short), rate: words(f, "rate", FIELD.rate), unit: words(f, "unit", FIELD.unit),
    who_did_it: words(f, "who_did_it", FIELD.name), notes: words(f, "notes", FIELD.long), tz: await getTz(),
  });
  if (!r.ok || !cost) return after(r, done ? "The job is written down." : "The job is planned. It shows in Today and on the calendar.", "/hay", "/hay/fields/[id]");
  const paid = await costToMoney(field, r.id, { cents: cost, on, title });
  return after(r, paid ? "The job is written down, and the cost is in Money." : "The job is written down. The cost was not saved: only people who handle this farm's money can add one.", "/hay", "/hay/fields/[id]");
}
