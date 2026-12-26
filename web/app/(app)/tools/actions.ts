"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getHorse } from "@/lib/data/care";
import { addLookToCare } from "@features/video-ai/server";
import {
  addRun, deleteDesign, deleteRun, removeContact, renameDesign, saveContact, saveDesign, saveUnits,
} from "@/lib/data/tools";
import { addDays, isYmd, longDate, todayIn } from "@/lib/care-dates";
import { cleanItems } from "@/lib/tools/arena";
import { formatMs, parseSplits, parseTime, patternLabel } from "@/lib/tools/runs";
import { UNITS_COOKIE, isUnits, unitsLabel } from "@/lib/units-system";
import { getTz } from "@core/config/tz";

// Every write from the Tools screens. Each returns plain words the form shows (and reads out).
export type ToolResult = { ok: boolean; message: string; id?: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuidOrNull = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

// ---- units -------------------------------------------------------------------------------------------
export async function setUnitsAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const units = str(f, "units", 10);
  if (!isUnits(units)) return { ok: false, message: "Pick US or metric." };
  const r = await saveUnits(units);
  // The cookie is set either way, so this phone shows the choice at once.
  (await cookies()).set(UNITS_COOKIE, units, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/tools", "layout");
  revalidatePath("/account");
  if (!r.ok) return { ok: false, message: `Shown in ${unitsLabel(units)} on this device, but it didn't save to your account: ${r.error}` };
  return { ok: true, message: `Units set to ${unitsLabel(units)}.` };
}

// ---- runs --------------------------------------------------------------------------------------------
async function checkHorse(id: string | null): Promise<string | null> {
  if (!id) return null;
  return (await getHorse(id)) ? null : "That horse isn't on your list.";
}

/** Save a run from the timer (splits come as ms) or the manual form (typed times). */
export async function saveRunAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const tz = await getTz();
  const today = todayIn(tz);
  const rawSource = str(f, "source", 10);
  const source = rawSource === "timer" || rawSource === "video" ? rawSource : "manual"; // video = timed frame by frame from the run's video
  const horseId = uuidOrNull(str(f, "horse", 40));
  const pattern = str(f, "pattern", 80) || null;
  const eventName = str(f, "event", 120) || null;
  const notes = str(f, "notes", 2000) || null;
  const date = str(f, "date", 10) || today;
  if (!isYmd(date)) return { ok: false, message: "Pick the date of the run." };
  if (date > addDays(today, 1)) return { ok: false, message: "That date is in the future. Pick the day you ran." };
  const bad = await checkHorse(horseId);
  if (bad) return { ok: false, message: bad };

  let ms: number | null;
  let splits: number[] | null = null;
  if (source === "timer" || source === "video") {
    ms = Number(str(f, "ms", 10));
    if (!Number.isInteger(ms) || ms <= 0 || ms > 3600000) return { ok: false, message: "Time a run first, then save it." };
    const raw = str(f, "splits", 400);
    if (raw) {
      const list = raw.split(",").map(Number);
      if (!list.every((v) => Number.isInteger(v) && v >= 0 && v <= 3600000) || list.length > 40) return { ok: false, message: "The split times didn't come through. Time the run again." };
      splits = list;
    }
  } else {
    ms = parseTime(str(f, "time", 20));
    if (ms === null) return { ok: false, message: "Type the time in seconds, for example 15.432 or 1:02.50." };
    const raw = str(f, "splits", 400);
    if (raw) {
      splits = parseSplits(raw);
      if (!splits) return { ok: false, message: "Split times should look like 3.2, 4.5, 4.6, 3.1 (seconds, with commas)." };
      const sum = splits.reduce((a, b) => a + b, 0);
      if (splits.length > 40) return { ok: false, message: "Up to 40 split times." };
      if (Math.abs(sum - ms) > 50) return { ok: false, message: `The split times add up to ${formatMs(sum)} s, but the run time is ${formatMs(ms)} s. Check them.` };
    }
  }
  const r = await addRun({ horseId, date, ms, splits, pattern, eventName, notes, source });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/tools/runs");
  const h = horseId ? await getHorse(horseId) : null;
  return {
    ok: true, id: r.id,
    message: `Saved: ${formatMs(ms)} s ${patternLabel(pattern).toLowerCase()}${h ? ` on ${h.barnName?.trim() || h.name}` : ""}, ${longDate(date)}.`,
  };
}

export async function deleteRunAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteRun(id);
  revalidatePath("/tools/runs");
}

// ---- arena designs -----------------------------------------------------------------------------------
const KINDS = ["arena", "course", "pattern", "dressage"] as const;

export async function saveDesignAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = uuidOrNull(str(f, "id", 40));
  const title = str(f, "title", 120);
  const kindIn = str(f, "kind", 20);
  const kind = (KINDS as readonly string[]).includes(kindIn) ? (kindIn as (typeof KINDS)[number]) : "arena";
  const widthM = Number(str(f, "width_m", 10));
  const lengthM = Number(str(f, "length_m", 10));
  if (!title) return { ok: false, message: "Give the design a name, for example 'Tuesday barrels'." };
  if (!(widthM >= 5 && widthM <= 400) || !(lengthM >= 5 && lengthM <= 400)) return { ok: false, message: "Arena sides must be between 5 and 400 metres (16 and 1,312 ft)." };
  let raw: unknown;
  try { raw = JSON.parse(str(f, "items", 40000) || "[]"); } catch { return { ok: false, message: "The drawing didn't come through. Try saving again." }; }
  const items = cleanItems(raw);
  const r = await saveDesign({ id, title, kind, widthM: Math.round(widthM * 100) / 100, lengthM: Math.round(lengthM * 100) / 100, items, notes: str(f, "notes", 2000) || null });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/tools/arena");
  return { ok: true, id: r.id, message: `Saved "${title}" with ${items.length} ${items.length === 1 ? "item" : "items"}.` };
}

export async function renameDesignAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = uuidOrNull(str(f, "id", 40));
  const title = str(f, "title", 120);
  if (!id) return { ok: false, message: "That design isn't on your list." };
  if (!title) return { ok: false, message: "Type a name." };
  const r = await renameDesign(id, title);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/tools/arena");
  return { ok: true, message: `Renamed to "${title}".` };
}

export async function deleteDesignAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteDesign(id);
  revalidatePath("/tools/arena");
  if (str(f, "back", 4) === "1") redirect("/tools/arena");
}

// ---- emergency contacts ------------------------------------------------------------------------------
const PHONE = /^[0-9+() .-]{7,25}$/;

export async function saveContactAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = uuidOrNull(str(f, "id", 40));
  const name = str(f, "name", 80);
  const phone = str(f, "phone", 25);
  const relation = str(f, "relation", 40) || null;
  if (!name) return { ok: false, message: "Type the person's name." };
  if (!PHONE.test(phone) || (phone.match(/\d/g) ?? []).length < 7) return { ok: false, message: "Type a phone number with at least 7 digits, for example 555-123-4567." };
  const r = await saveContact({ id, name, phone, relation });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/tools/emergency");
  revalidatePath("/tools/stall-card", "layout");
  return { ok: true, message: `${id ? "Updated" : "Added"} ${name}.` };
}

export async function removeContactAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await removeContact(id);
  revalidatePath("/tools/emergency");
}

// ---- save a calculator's answer on a horse's record ------------------------------------------------------
const TOOL_KINDS = { weight: { area: "health", label: "Weight" }, body_condition: { area: "health", label: "Body condition score" }, deworm: { area: "vaccines", label: "Deworming dose" } } as const;
export async function saveToolResultAction(horseId: string, kind: string, result: string, details: string): Promise<ToolResult> {
  try {
    const k = (TOOL_KINDS as Record<string, { area: string; label: string }>)[kind];
    const id = uuidOrNull(horseId);
    if (!k || !id) return { ok: false, message: "Pick a horse first." };
    const horse = await getHorse(id);
    if (!horse) return { ok: false, message: "That horse isn't on your list." };
    const text = String(result).trim().slice(0, 200);
    if (!text) return { ok: false, message: "Fill in the calculator first." };
    const saved = await addLookToCare({
      animalId: id, area: k.area, kind, title: k.label, date: todayIn(await getTz()),
      details: { result: text, findings: String(details).trim().slice(0, 1000), source: "tool" },
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    revalidatePath("/care/[horseId]", "page");
    return { ok: true, message: `${k.label} saved on ${horse.barnName?.trim() || horse.name}'s record.`, id: saved.id };
  } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
}
