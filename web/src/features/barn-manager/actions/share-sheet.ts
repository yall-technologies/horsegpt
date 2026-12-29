"use server";
import { headers } from "next/headers";
import { getTz } from "@core/config/tz";
import { DAY_NAMES } from "@/lib/barn-shared";
import { longDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { snapshotCsv } from "@/lib/care-share";
import { createShare } from "@/lib/data/care-share";
import { barnView } from "../data/barn";
import { barnOn, OFF_NOTE } from "../data/barn-on";
import { careSheets } from "../data/horse-cards";
import { optionsFor } from "../data/options";
import { barnRows } from "../data/rows";
import type { HorseJob } from "../data/horse-cards";
import { labelOf } from "../domain/lists";
import { isId } from "../domain/parse-form";
import { clock } from "../domain/say";
import { shareTables } from "../domain/share-sheet";

const MS_IN_HOUR = 3_600_000;
export type Shared = { ok: boolean; message: string; url?: string };
const no = (message: string): Shared => ({ ok: false, message });

/** Freezes a horse's feed and care sheet into a link that stops on its own. For its owner and people who can edit at the barn. */
export async function shareSheet(barn: string, horse: string, hours: number): Promise<Shared> {
  if (!isId(barn) || !isId(horse)) return no("Reload the page and try again.");
  if (!(await barnOn())) return no(OFF_NOTE);
  const view = await barnView(Promise.resolve({ barn }));
  if (view.barn?.barn_id !== barn) return no("That horse isn't at a barn you're on.");
  const tz = await getTz(), today = todayIn(tz);
  const [sheets, jobs, { duties }] = await Promise.all([careSheets(barn, today), barnRows<HorseJob>("barn_horse_jobs", "id,duty_key,days,at_time,minutes,note", barn, { eq: { animal_id: horse, active: true }, order: "at_time" }), optionsFor(barn, ["duties"])]);
  const s = sheets.find((x) => x.id === horse);
  if (!s) return no("That horse isn't at this barn.");
  if (!view.can.edit && (!view.me || s.owner !== view.me)) return no("Only the horse's owner or people who can edit at this barn can share this.");
  const tables = shareTables({
    handling: s.card?.handling ?? null, gear: s.card?.turnout_gear ?? null, feeds: s.feeds,
    jobs: jobs.rows.map((j) => ({ label: labelOf(duties, j.duty_key), days: j.days.length === DAY_NAMES.length ? "Every day" : j.days.map((d) => DAY_NAMES[d]).join(", "), time: clock(j.at_time), minutes: j.minutes, note: j.note })),
  });
  if (!tables.some((t) => t.rows.length)) return no("There is nothing on this horse's sheet to share yet.");
  const end = new Date(Date.now() + hours * MS_IN_HOUR).toISOString(), until = `${longDate(ymdIn(end, tz))}, ${timeIn(end, tz)}`;
  const r = await createShare(snapshotCsv({ title: `${s.name}: feed and care sheet`, subtitle: `From ${view.barn.name}`, made: longDate(today), expires: until, sections: tables.map((t) => t.key) }, tables), { animalId: horse, hours, label: "Feed and care sheet" });
  if (!r.ok) return no(r.error);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return { ok: true, message: `The link is ready and works until ${until}. Send it to whoever needs it.`, url: `${h.get("x-forwarded-proto") ?? "https"}://${host}/api/care-share/${encodeURIComponent(r.token)}` };
}
