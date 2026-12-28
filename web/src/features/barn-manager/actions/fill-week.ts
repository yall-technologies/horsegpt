"use server";
import { getTz } from "@core/config/tz";
import { addDays, isYmd, startOfWeek, weekday, zonedToUtc } from "@/lib/care-dates";
import { send } from "../data/call";
import { shiftDesk } from "../data/shifts";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

const WEEK = 7;
const HM = "08:00".length;

/** Puts a saved shift on every day it runs this week, one open spot for each person it needs. Spots already there stay. */
export async function fillWeek(barn: string, template: string, week: string): Promise<Told> {
  if (!isId(barn) || !isId(template) || !isYmd(week)) return { ok: false, message: "Reload the page and try again." };
  const first = startOfWeek(week);
  const [tz, desk] = await Promise.all([getTz(), shiftDesk(barn, first)]);
  const t = desk.templates.find((x) => x.id === template);
  if (!t) return { ok: false, message: "That saved shift isn't there any more." };
  const start = t.starts.slice(0, HM), end = t.ends.slice(0, HM);
  const rows = Array.from({ length: WEEK }, (_, i) => addDays(first, i)).filter((d) => t.days.includes(weekday(d))).flatMap((day) => {
    const have = desk.shifts.filter((s) => s.date === day && s.title === t.name && s.start === start).length;
    return Array.from({ length: Math.max(0, t.people - have) }, () => ({
      barn_id: barn, animal_id: null, area_code: "staff", kind: "shift", title: t.name, starts_at: zonedToUtc(day, start, tz), ends_at: zonedToUtc(day, end, tz),
      all_day: false, tz, assignees: [], visibility: "shared", repeat_freq: "none", repeat_interval: 1,
    }));
  });
  if (!rows.length) return { ok: true, message: "This week already has all of them." };
  return told(await send("calendar_events", (sb) => sb.from("calendar_events").insert(rows)), `Added ${rows.length} open ${rows.length === 1 ? "shift" : "shifts"}. People can take them now.`);
}
