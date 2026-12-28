"use server";
import { vitalsText } from "@/lib/vitals-form";
import { revalidatePath } from "next/cache";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import { addDays, addMonths, isYmd, longDate, repeatRule, todayIn, weekday, zonedToUtc, type Repeat } from "@/lib/care-dates";
import { kindLabel, kindOf, writesRecord } from "@/lib/care-kinds";
import { addCareRecord, callName, getHorse, saveHelperAnswer, updateHorseField, type CareDetails } from "@/lib/data/care";
import { addCalendarItem, addReminders, getCalendarItem, moveCalendarItem } from "@/lib/data/calendar";
import { completeItem } from "@features/today-reminders/server";
import { boxesOf, filledBoxes } from "@features/horse-health";
import { healthLists } from "@features/horse-health/server";
import { QUESTION_BY_KEY, fillName, whenToDate, type Effect } from "@features/chat-ai";
import { getTz } from "@core/config/tz";

// Every write from the care screens. Each returns a plain-words result the form shows (and reads out).
export type FormResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuidOrNull = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

function refresh() {
  for (const p of ["/today", "/calendar", "/areas"]) revalidatePath(p);
  revalidatePath("/areas/[slug]", "page");
  revalidatePath("/care/[horseId]", "page");
}

async function horseName(id: string | null) {
  if (!id) return null;
  const h = await getHorse(id);
  return h ? callName(h) : null;
}

const NEXT_IN = /^(\d{1,3})([dwm])$/;
const DAYS_IN_WEEK = 7;
const nextFrom = (date: string, n: number, unit: string) => (unit === "m" ? addMonths(date, n) : addDays(date, unit === "w" ? n * DAYS_IN_WEEK : n));

/** Add a care record from the direct form (no chat needed). Optionally puts the next one on the calendar. */
export async function addRecordAction(_: FormResult, f: FormData): Promise<FormResult> {
  const tz = await getTz();
  const today = todayIn(tz);
  const animalId = uuidOrNull(str(f, "horse"));
  const kind = str(f, "kind", 40);
  const { kinds } = await healthLists();
  const k = kindOf(kind, kinds);
  const areaIn = str(f, "area", 20);
  const area: AreaSlug = k?.area ?? (isAreaSlug(areaIn) ? areaIn : "health");
  const date = str(f, "date", 10);
  if (!kind) return { ok: false, message: "Pick what kind of record this is." };
  if (!isYmd(date)) return { ok: false, message: "Pick the date it happened." };
  if (date > addDays(today, 1)) return { ok: false, message: "That date is in the future. For something coming up, add it to the calendar instead." };
  if (animalId && !(await getHorse(animalId))) return { ok: false, message: "That horse isn't on your list." };
  const details: CareDetails = filledBoxes(f, boxesOf(k));
  if (kind === "vitals") {
    const text = vitalsText({ temp: str(f, "v_temp", 7), pulse: str(f, "v_pulse", 7), resp: str(f, "v_resp", 7), weight: str(f, "v_weight", 7) });
    if (text) details.result = text;
  }
  const costRaw = str(f, "cost", 12).replace(/[$,]/g, "");
  const cost = costRaw && Number.isFinite(Number(costRaw)) ? Math.round(Number(costRaw) * 100) / 100 : null;
  const label = kindLabel(kind, kinds);
  const title = str(f, "title", 120) || (details.product ? `${details.product}` : label);

  const nextIn = str(f, "next", 6);
  const m = NEXT_IN.exec(nextIn);
  const nextDate = isYmd(nextIn) ? nextIn : m ? nextFrom(date, Number(m[1]), m[2] ?? "") : null;
  // The next date is part of the record, so fixing or taking off the record moves or clears it on the calendar too. A barn-wide note has no record to hang it on.
  const saved = await addCareRecord({ animalId, area, kind, title, date, details, cost, onlyMe: str(f, "only_me", 1) === "1", nextDueOn: kind === "note" ? null : nextDate });
  if (!saved.ok) return { ok: false, message: saved.error };

  let next = nextDate ? ` Next one is on the calendar for ${longDate(nextDate)}.` : "";
  if (nextDate && kind === "note") {
    const due = await addCalendarItem({ animalId, area, kind, title: `${label} due`, startsAt: zonedToUtc(nextDate, null, tz), allDay: true, sourceKind: "care_record", sourceId: saved.id });
    if (!due.ok) next = ` The record is saved, but the next date didn't go on the calendar: ${due.error}`;
  }
  refresh();
  const hn = await horseName(animalId);
  return { ok: true, message: `Saved: ${title}, ${longDate(date)}${hn ? `, on ${hn}'s record` : ""}.${next}` };
}

/** A helper answer. Re-reads the question on the server, so only its own answers can be saved. */
export async function answerHelperAction(f: FormData): Promise<{ ok: boolean; reply: string }> {
  const tz = await getTz();
  const today = todayIn(tz);
  const key = str(f, "key", 120);
  const animalId = uuidOrNull(str(f, "horse"));
  const skip = str(f, "skip", 4) === "1";
  const chipIndex = Number(str(f, "chip", 3));
  const picked = str(f, "date", 10);
  const horse = animalId ? await getHorse(animalId) : null;
  if (animalId && !horse) return { ok: false, reply: "That horse isn't on your list any more." };
  const hn = horse ? callName(horse) : null;

  // "Is it done?" about a calendar item.
  if (key.startsWith("due:")) {
    const itemId = key.split(":")[1] ?? "";
    const item = await getCalendarItem(itemId);
    if (!item) return { ok: false, reply: "That item is no longer on the calendar." };
    const area = item.area;
    if (skip) {
      await saveHelperAnswer({ area, animalId: item.animalId, questionKey: key, text: item.title, status: "skipped", answer: null, savedRecord: null });
      return { ok: true, reply: "Skipped. It stays on the calendar." };
    }
    if (chipIndex === 0) {
      const done = await completeItem(item.id, item.occursAt);
      if (!done.ok) return { ok: false, reply: done.error };
      refresh();
      await saveHelperAnswer({ area, animalId: item.animalId, questionKey: key, text: item.title, status: "answered", answer: "Already done", savedRecord: null });
      return { ok: true, reply: writesRecord(item.kind) ? `Marked done and logged on ${hn ?? "the"} record${hn ? "" : "s"}.` : "Marked done." };
    }
    if (chipIndex === 1) {
      const target = zonedToUtc(addDays(today, 3), "09:00", tz);
      const minutes = Math.round((new Date(item.startsAt).getTime() - new Date(target).getTime()) / 60000);
      const r = minutes > 0 ? await addReminders(item.id, [minutes]) : await moveCalendarItem(item, addDays(today, 3), tz);
      await saveHelperAnswer({ area, animalId: item.animalId, questionKey: key, text: item.title, status: "answered", answer: "Remind me in 3 days", savedRecord: null });
      refresh();
      return r.ok ? { ok: true, reply: `OK. I'll remind you on ${longDate(addDays(today, 3))}.` } : { ok: false, reply: r.error };
    }
    return { ok: false, reply: "Pick one of the answers." };
  }

  const q = QUESTION_BY_KEY.get(key);
  if (!q) return { ok: false, reply: "That question isn't available any more." };
  const text = fillName(q.text, hn);
  if (q.perHorse && !horse) return { ok: false, reply: "Pick a horse first." };
  if (skip) {
    const s = await saveHelperAnswer({ area: q.area, animalId, questionKey: key, text, status: "skipped", answer: null, savedRecord: null });
    return s.ok ? { ok: true, reply: "Skipped. I won't ask that again." } : { ok: true, reply: "Skipped for now." };
  }

  let effect: Effect | null = null;
  let answer = "";
  if (picked) {
    if (!q.pickDate || !isYmd(picked) || picked > today) return { ok: false, reply: "Pick a date that has already happened." };
    effect = { t: "record", kind: q.pickDate.kind, product: q.pickDate.product, when: "month" };
    answer = longDate(picked);
  } else {
    const chip = q.chips[chipIndex];
    if (!chip) return { ok: false, reply: "Pick one of the answers." };
    effect = chip.effect;
    answer = chip.label;
  }

  let reply = "Got it. I'll remember that.";
  let savedRecord: string | null = null;
  if (effect.t === "record") {
    const k = kindOf(effect.kind);
    const date = picked || whenToDate(effect.when, today);
    const title = effect.product ?? kindLabel(effect.kind);
    const rec = await addCareRecord({
      animalId, area: k?.area ?? q.area, kind: effect.kind, title, date,
      details: { ...(effect.product ? { product: effect.product } : {}), ...(picked ? {} : { approx: true }) },
    });
    if (!rec.ok) return { ok: false, reply: rec.error };
    savedRecord = rec.id;
    reply = `Saved: ${title}, ${picked ? "" : "about "}${longDate(date)}${hn ? `, on ${hn}'s record` : ""}.`;
    if (k && (k.nextMonths || k.nextWeeks)) {
      let next = k.nextWeeks ? addDays(date, k.nextWeeks * 7) : addMonths(date, k.nextMonths!);
      if (next < today) next = today;
      const due = await addCalendarItem({ animalId, area: k.area, kind: effect.kind, title: `${title} due`, startsAt: zonedToUtc(next, null, tz), allDay: true, sourceKind: "care_record", sourceId: rec.id });
      if (due.ok) reply += ` The next one is on the calendar for ${longDate(next)}.`;
    }
  } else if (effect.t === "repeat") {
    const rep: Repeat = effect.days ? { freq: "DAILY", interval: effect.days } : effect.months ? { freq: "MONTHLY", interval: effect.months } : { freq: "WEEKLY", interval: effect.weeks ?? 1 };
    let start = effect.days ? today : effect.months ? addMonths(today, effect.months) : addDays(today, 7 * (effect.weeks ?? 1));
    if (effect.weekday !== undefined) start = addDays(today, ((effect.weekday - weekday(today) + 7) % 7) || 7);
    const title = hn ? `${effect.title}: ${hn}` : effect.title;
    const it = await addCalendarItem({ animalId, area: q.area, kind: effect.kind, title, startsAt: zonedToUtc(start, effect.days ? "07:00" : null, tz), allDay: !effect.days, repeatRule: repeatRule(rep) });
    if (!it.ok) return { ok: false, reply: it.error };
    savedRecord = it.id;
    reply = `On the calendar: ${title}, starting ${longDate(start)}, ${answer.toLowerCase()}.`;
  } else if (effect.t === "sex") {
    const r = await updateHorseField(animalId!, "sex", effect.value);
    if (!r.ok) return { ok: false, reply: r.error };
    reply = `Saved: ${hn} is a ${effect.value}.`;
  }
  const s = await saveHelperAnswer({ area: q.area, animalId, questionKey: key, text, status: "answered", answer, savedRecord });
  if (!s.ok && effect.t === "note") return { ok: false, reply: s.error };
  refresh();
  return { ok: true, reply };
}
