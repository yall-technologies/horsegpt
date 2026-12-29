import "server-only";
import { reportProblem, tickHorse } from "@/lib/data/barn-deep";
import { allDone, feedTick, tick } from "@/lib/data/barn";
import { horseKey, withPhotoFlag } from "@/lib/rounds";
import { db } from "@core/data/db";
import { isId } from "../domain/parse-form";
import { wordsOf } from "../domain/waiting";
import { send, type Sent } from "./call";

type Args = Record<string, unknown>;
type Saved = { ok: boolean; error?: string };
export const GONE: Sent = { ok: false, error: "That isn't there any more." };
const sent = (r: Saved): Sent => (r.ok ? { ok: true, data: null } : { ok: false, error: r.error ?? "That didn't save." });
const ITEM = /^[A-Za-z0-9_-]{1,40}$/;
const NOTE_MAX = 480;
const LABEL_MAX = 80;

export async function lateFeed(a: Args, day: string): Promise<Sent> {
  const plan = wordsOf(a, "plan");
  return isId(plan) ? sent(await feedTick(plan, day, a.on === true, null)) : GONE;
}
export async function lateJob(a: Args, day: string): Promise<Sent> {
  const barn = wordsOf(a, "barn"), job = wordsOf(a, "id");
  if (!isId(barn) || !isId(job)) return GONE;
  return send("barn_job_ticks", (sb) => (a.on === true
    ? sb.from("barn_job_ticks").upsert({ barn_id: barn, job_id: job, on_date: day }, { onConflict: "job_id,on_date", ignoreDuplicates: true })
    : sb.from("barn_job_ticks").delete().eq("job_id", job).eq("on_date", day)));
}
export async function lateCheck(a: Args, day: string): Promise<Sent> {
  const list = wordsOf(a, "list"), key = wordsOf(a, "key");
  return isId(list) && ITEM.test(key) ? sent(await tick(list, key, day, a.on === true, a.different === true)) : GONE;
}
export async function lateCheckAll(a: Args, day: string): Promise<Sent> {
  const list = wordsOf(a, "list");
  return isId(list) ? sent(await allDone(list, day, wordsOf(a, "note").slice(0, NOTE_MAX) || null, a.different === true)) : GONE;
}
/** One horse on a checklist. A problem also goes on the horse's record, once: a tick that is already there was sent before. */
export async function lateCheckHorse(a: Args, day: string): Promise<Sent> {
  const list = wordsOf(a, "list"), item = wordsOf(a, "key"), horse = wordsOf(a, "horse"), note = wordsOf(a, "note").trim().slice(0, NOTE_MAX);
  if (!isId(list) || !isId(horse) || !ITEM.test(item)) return GONE;
  const key = horseKey(item, horse), wrong = Boolean(note), photo = a.photo === true;
  const { sb } = await db();
  const before = await sb.from("checklist_ticks").select("something_different").eq("checklist_id", list).eq("item_key", key).eq("on_date", day).limit(1);
  // Somebody else's "fine" doesn't hide a problem this person saw.
  if (a.on === true && before.data?.length && (!wrong || before.data[0]?.something_different)) return { ok: true, data: null };
  const r = await tickHorse(list, key, a.on === true, day, { problem: wrong, note: wrong ? withPhotoFlag(note, photo) || null : null });
  if (!r.ok || !wrong || a.on !== true) return sent(r);
  const barn = wordsOf(a, "barn");
  return sent(await reportProblem({ animalId: horse, round: wordsOf(a, "round").slice(0, LABEL_MAX), item: wordsOf(a, "item").slice(0, LABEL_MAX), note, photo, barnId: isId(barn) ? barn : null, date: day }));
}
