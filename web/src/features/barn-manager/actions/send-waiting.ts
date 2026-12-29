"use server";
import { barnNumbers } from "../data/barn-live";
import { getTz } from "@core/config/tz";
import type { Waiting } from "@features/barn-manager/offline/domain/waiting";
import { todayIn } from "@/lib/care-dates";
import { send, type Sent } from "../data/call";
import { GONE, lateCheck, lateCheckAll, lateCheckHorse, lateFeed, lateJob } from "../data/late-ticks";
import { isStep, turnoutTick } from "../data/turnout-tick";
import { me } from "@/lib/data/barn-team";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";
import { boxesOf, isKind, whenDone, wordsOf, type WaitingKind } from "../domain/waiting";
import { doThing } from "./do-thing";
import { saveForm } from "./save-form";

const DONE = "Saved.";
type When = { day: string; at: string };
type Run = (w: Waiting, when: When) => Promise<Sent>;
const heard = (r: Told): Sent => (r.ok ? { ok: true, data: null } : { ok: false, error: r.message });

const RUN: Record<WaitingKind, Run> = {
  feed: (w, { day }) => lateFeed(w.args, day),
  job: (w, { day }) => lateJob(w.args, day),
  check: (w, { day }) => lateCheck(w.args, day),
  checkHorse: (w, { day }) => lateCheckHorse(w.args, day),
  checkAll: (w, { day }) => lateCheckAll(w.args, day),
  chore: async ({ args }) => {
    const act = wordsOf(args, "act");
    return act.startsWith("chore") ? heard(await doThing(act, { event: wordsOf(args, "event"), occurs_at: wordsOf(args, "occurs_at") })) : GONE;
  },
  turnout: async ({ args }, when) => {
    const step = wordsOf(args, "step");
    return isStep(step) ? turnoutTick(wordsOf(args, "barn"), wordsOf(args, "group"), step, wordsOf(args, "why"), when) : GONE;
  },
  clock: async ({ args, ref }, { at }) => {
    const barn = wordsOf(args, "barn");
    if (!isId(barn)) return GONE;
    return send("barn_clock_late", (sb) => sb.rpc("barn_clock_late", { p_barn: barn, p_dir: wordsOf(args, "dir"), p_at: at, p_ref: ref, p_job: wordsOf(args, "note") || null }));
  },
  form: async ({ args, ref }) => {
    const boxes = boxesOf(args);
    if (!boxes) return GONE;
    boxes.set("ref", ref);
    return heard(await saveForm(null, boxes));
  },
};

/** Saves one piece of barn work a phone kept with no signal, on the day and at the time it was done. */
export async function sendWaiting(w: Waiting): Promise<Told> {
  if (!w || !isId(w.ref) || !isKind(w.kind) || !w.args || typeof w.args !== "object") return { ok: false, message: "This phone kept something it can't read. Do it again on the screen." };
  const [who, tz, { barn_late_hours }] = await Promise.all([me(), getTz(), barnNumbers(["barn_late_hours"])]);
  if (who !== w.who) return { ok: false, message: "This was done by another member. They can send it from their own sign-in." };
  const when = whenDone(w, todayIn(tz), Date.now(), barn_late_hours);
  if (!when) return { ok: false, message: "This was done too long ago to send now. Ask a manager to add it." };
  return told(await RUN[w.kind](w, when), DONE);
}
