"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, timeIn, todayIn, zonedToUtc } from "@/lib/care-dates";
import type { DoseInput } from "@/lib/dose-input";
import { doubleDoseWords } from "@/lib/double-dose-words";
import { getMe } from "@core/supabase/server";
import { addCareRecord, callName, getHorse, listHorses } from "@/lib/data/care";
import { createPlansForHorses, giveDose, myName } from "@/lib/data/medicine";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { fecPlan, parseEpg, reductionPercent, reductionWords } from "@/lib/parasite";
import { shotsFor, type ShotRecord } from "@/lib/shots-view";
import { cogginsExpiry, vaccineByKey } from "@/lib/vaccines";
import { rollNext } from "@/lib/due-rules";
import { getTz } from "@core/config/tz";
import { addMonths } from "@/lib/care-dates";

// Medicine plans for one or many horses, giving a dose (who, when, note), and logging vaccines, deworming, fecal counts and Coggins.
export type Result = { ok: boolean; message: string } | null;
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const ROUTES = ["oral", "im", "iv", "sq", "topical", "joint", "eye", "other"];
const refresh = () => { for (const p of ["/health/medicine", "/health/shots", "/care", "/calendar", "/today", "/reminders", "/barn/stock"]) revalidatePath(p); };

export async function startMedicineAction(_: Result, f: FormData): Promise<Result> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const ids = [...new Set(f.getAll("horse").map(String).filter(isUuid))].slice(0, 30);
    if (!ids.length) return { ok: false, message: "Pick at least one horse." };
    const horses = await Promise.all(ids.map((i) => getHorse(i)));
    if (horses.some((h) => !h)) return { ok: false, message: "One of those horses isn't on your list." };
    const drug = str(f, "drug", 120);
    if (!drug) return { ok: false, message: "Say what the medicine is, for example \"Adequan i.m.\"." };
    const doses = Math.floor(Number(str(f, "doses", 5)));
    if (!(doses >= 1 && doses <= 1000)) return { ok: false, message: "Give between 1 and 1000 doses." };
    const every = Number(str(f, "every", 5));
    if (!(every >= 1 && every <= 720)) return { ok: false, message: "Pick how many hours apart the doses are (1 to 720)." };
    const date = str(f, "date", 10) || today, time = str(f, "time", 5) || "07:00";
    if (!isYmd(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Pick the day and time of the first dose." };
    const doseRaw = str(f, "dose", 10).replace(",", ".");
    const dose = doseRaw ? Number(doseRaw) : null;
    if (dose != null && !(dose > 0)) return { ok: false, message: "The amount per dose should be more than 0." };
    const route = str(f, "route", 10), remind = str(f, "remind", 5);
    const r = await createPlansForHorses(ids, {
      drug, startsAt: zonedToUtc(date, time, tz), doses, everyHours: Math.round(every), dose, doseUnit: str(f, "unit", 20) || null,
      route: ROUTES.includes(route) ? route : null, notes: str(f, "notes", 1000) || null,
      remindMinutes: remind === "" ? null : Math.max(0, Math.min(10080, Math.floor(Number(remind)) || 0)),
    });
    refresh();
    const names = (list: string[]) => list.map((id) => callName(horses[ids.indexOf(id)]!)).join(", ");
    if (!r.saved.length) return { ok: false, message: r.failed[0]?.error ?? "That didn't save. Check your signal and try again." };
    const ok = `Started ${drug} for ${names(r.saved)}: ${doses} dose${doses === 1 ? "" : "s"}, each on the calendar.`;
    return r.failed.length ? { ok: true, message: `${ok} Not saved for ${names(r.failed.map((x) => x.id))}: try those again.` } : { ok: true, message: ok };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** Saves one dose. `retry` means the server had no answer, so the phone keeps the dose and sends it again; clientRef stops a second copy. */
export async function giveDoseAction(p: DoseInput & { clientRef: string; member: string }): Promise<{ ok: boolean; message: string; retry?: boolean; warn?: boolean }> {
  try {
    if (!isUuid(p.eventId) || !isUuid(p.planId) || Number.isNaN(Date.parse(p.originalAt))) return { ok: false, message: "That dose is gone." };
    if (!isUuid(p.clientRef)) return { ok: false, message: "That dose is gone." };
    const me = await getMe();
    if (!me) return { ok: false, message: "Sign in again, then it can be sent." };
    if (p.member && p.member !== String(me.memberNo)) return { ok: false, message: "Someone else saved this dose. It sends when they sign in on this phone." };
    const t = Date.parse(p.givenAt);
    const at = Number.isFinite(t) && Math.abs(t - Date.now()) < 14 * 86_400_000 ? new Date(t).toISOString() : new Date().toISOString();
    const by = p.givenBy.trim().slice(0, 60) || (await myName());
    const r = await giveDose({ eventId: p.eventId, originalAt: p.originalAt, planId: p.planId, doseNo: Math.floor(p.doseNo), drug: p.drug.slice(0, 120), dose: p.dose, unit: p.unit,
      givenBy: by, givenAtIso: at, note: p.note.trim().slice(0, 500) || null, takeFromStock: p.takeFromStock, clientRef: p.clientRef });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(); revalidatePath(`/care/${p.horseId}`);
    const done = `Dose ${p.doseNo} marked given${by ? ` by ${by}` : ""}.${r.id.stock ? ` ${r.id.stock}` : ""}`;
    if (!r.id.double) return { ok: true, message: done };
    const tz = await getTz();
    return { ok: true, warn: true, message: `${done} ${doubleDoseWords(r.id.double, (iso) => timeIn(iso, tz))}` };
  } catch { return { ok: false, retry: true, message: OFFLINE }; }
}

// ---- vaccines, deworming, fecal counts, Coggins ---------------------------------------------------
const KINDS = { vaccine: { area: "vaccines" as const, app: "vaccine", label: "Vaccine" }, deworm: { area: "vaccines" as const, app: "deworm", label: "Deworming" },
  fecal_count: { area: "vaccines" as const, app: "fecal_count", label: "Fecal egg count" }, coggins: { area: "travel" as const, app: "coggins", label: "Coggins test" } };

async function horseRecords(horseId: string): Promise<ShotRecord[]> {
  const { sb } = await db();
  const r = await loadRows<{ animal_id: string; kind: string; occurred_on: string; title: string | null; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("animal_id,kind,occurred_on,title,details").eq("animal_id", horseId).in("kind", ["vaccine", "deworm", "fecal_count", "coggins"]).order("occurred_on", { ascending: false }).limit(300));
  return r.rows.map((x) => ({ horseId: x.animal_id, kind: x.kind, on: x.occurred_on, title: x.title, details: x.details }));
}

export async function logShotAction(_: Result, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const kind = str(f, "kind", 12) as keyof typeof KINDS;
    const k = KINDS[kind];
    if (!k) return { ok: false, message: "Pick what you are logging." };
    const ids = [...new Set(f.getAll("horse").map(String).filter(isUuid))].slice(0, 30);
    if (!ids.length) return { ok: false, message: "Pick at least one horse." };
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day it was done. It can't be in the future." };
    const product = str(f, "product", 120), lot = str(f, "lot", 60), givenBy = str(f, "givenBy", 80), notes = str(f, "notes", 500);
    const keys = f.getAll("vaccine").map(String).filter((x) => vaccineByKey(x));
    const epgText = str(f, "epg", 12).replace(",", "");
    const epg = epgText ? parseEpg(epgText) : null;
    if (kind === "vaccine" && !keys.length && !product) return { ok: false, message: "Tick which vaccines were given, or type the product name." };
    if (kind === "fecal_count" && epg == null) return { ok: false, message: "Type the eggs per gram from the lab, for example 250. Use 0 if none." };
    const horses = await listHorses();
    const out: string[] = [];
    for (const id of ids) {
      const h = horses.rows.find((x) => x.id === id);
      if (!h) return { ok: false, message: "One of those horses isn't on your list." };
      const before = await horseRecords(id);
      const age = h.foalYear ? Number(date.slice(0, 4)) - h.foalYear : null;
      const names = keys.map((x) => vaccineByKey(x)!.name);
      const title = kind === "vaccine" ? (product || names.join(", ")) : kind === "fecal_count" ? `Fecal egg count: ${epg} eggs per gram` : product || k.label;
      const details: Record<string, unknown> = {};
      if (product) details.product = product;
      if (lot) details.lot = lot;
      if (givenBy) details.givenBy = givenBy;
      if (notes) details.findings = notes;
      if (kind === "vaccine" && keys.length) details.vaccine_keys = keys;
      if (kind === "fecal_count") { details.epg = epg; details.result = `${epg} eggs per gram`; }
      // Next due date for each kind.
      let next: string | null = null;
      const after: ShotRecord[] = [{ horseId: id, kind, on: date, title, details }, ...before];
      if (kind === "vaccine") { const months = Math.min(...(keys.length ? keys.map((x) => vaccineByKey(x)!.boosterMonths) : [12])); next = addMonths(date, months); }
      else if (kind === "coggins") next = cogginsExpiry(date);
      else { const plan = shotsFor(id, after, date, { ageYears: age }).plan; next = (kind === "deworm" ? plan.nextDewormOn : plan.nextFecOn) ?? rollNext("deworm", date); }
      const saved = await addCareRecord({ animalId: id, area: k.area, kind: k.app, title, date, details, nextDueOn: next });
      if (!saved.ok) return { ok: false, message: `${callName(h)}: ${saved.error}` };
      let extra = "";
      if (kind === "fecal_count" && epg != null) {
        const plan = shotsFor(id, after, date, { ageYears: age }).plan;
        const dew = before.find((r) => r.kind === "deworm" && r.on <= date && r.on >= addDays(date, -28));
        const prior = dew ? before.find((r) => r.kind === "fecal_count" && r.on < dew.on) : null;
        const pEpg = prior ? (typeof prior.details?.epg === "number" ? (prior.details.epg as number) : parseEpg(String(prior.details?.result ?? ""))) : null;
        const red = pEpg != null ? reductionPercent(pEpg, epg) : null;
        extra = ` ${plan.shedder ? `${plan.shedder === "high" ? "High" : plan.shedder === "moderate" ? "Moderate" : "Low"} shedder. ` : ""}${red != null ? reductionWords(red) : ""}`;
      }
      out.push(`${callName(h)}${next ? `: next due ${next}` : ""}.${extra}`);
    }
    refresh();
    return { ok: true, message: `Logged ${k.label.toLowerCase()}. ${out.join(" ")}`.trim() };
  } catch { return { ok: false, message: OFFLINE }; }
}
