"use server";
import type { AreaSlug } from "@/lib/areas";
import { kindOf } from "@/lib/care-kinds";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addCalendarItem } from "../data/calendar-write";
import { setAlerts } from "../data/item-data";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { parseItemForm } from "../domain/item-form";
import { clip } from "../domain/reminder-parse";
import { planWords } from "../domain/repeat-plan";
import { type SavedItem } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

const KIND_MAX = 30;

export async function addItemAction(_: SavedItem | null, f: FormData): Promise<SavedItem> {
  return runAction(async () => {
    const tz = await getTz(), rules = await loadDaysheetRules();
    const p = parseItemForm(f, tz, rules);
    if (!p.ok) return p;
    const v = p.value;
    const sent = clip(String(f.get("kind") ?? ""), KIND_MAX);
    const asked = sent === "event" || kindOf(sent) ? sent : "";
    const mine = v.visibility === "private";
    const made = await addCalendarItem({
      animalId: null, animalIds: v.horses, area: v.area as AreaSlug, kind: mine && !v.horses.length ? "personal" : asked || (mine ? "personal" : "event"), title: v.title, notes: v.notes, startsAt: v.startsAt, endsAt: v.endsAt,
      allDay: v.allDay, plan: v.repeat, visibility: v.visibility, barnId: v.barnId, assignees: v.people, usualAlert: false,
    });
    if (!made.ok) return { ok: false, message: made.error };
    const a = v.alerts.minutes.length ? await setAlerts(made.id, v.alerts, v.people) : null;
    refreshDay();
    const words = planWords(v.repeat);
    const saved = `Saved: ${v.title}, ${shortDate(v.date, todayIn(tz))}${words ? `. ${words}` : ""}.`;
    if (a && !a.ok) return { ok: true, id: made.id, at: v.startsAt, message: `${saved} The alert didn't set: ${a.error}` };
    return { ok: true, id: made.id, at: v.startsAt, message: `${saved}${a ? " Alert set." : ""}` };
  });
}
