"use server";
import { db } from "@core/data/db";
import { forgetMyEntries } from "@/lib/data/events";
import { change } from "../data/call";
import { readLines, type SentLine } from "../domain/entry-lines";
import { after } from "../services/after";
import { entryPages, id, say, slug, type FormResult } from "../domain/form";

/** The office's check-in, draw and live board read the name on the entry, so a picked horse's name goes with it. */
async function withNames(lines: SentLine[]): Promise<SentLine[]> {
  const ids = lines.flatMap((l) => l.animal_id ?? []);
  if (!ids.length) return lines;
  const { sb } = await db();
  const { data } = await sb.from("animals").select("id,name,barn_name").in("id", ids);
  const names = new Map(((data ?? []) as { id: string; name: string | null; barn_name: string | null }[]).map((a) => [a.id, a.name || a.barn_name]));
  return lines.map((l) => (l.animal_id ? { ...l, horse_name: names.get(l.animal_id) ?? null } : l));
}

/** All lines go in together or none do, so nobody ends up half entered. */
export async function sendEntriesAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), s = slug(f);
  if (!event || !s) return say(false, "That event wasn't found.");
  const read = readLines(String(f.get("lines") ?? ""));
  if ("problem" in read) return say(false, read.problem);
  const r = await change("entries_send", { p_event: event, p_lines: await withNames(read.lines), p_agreed: f.get("agree") === "1" });
  if (r.ok) forgetMyEntries((await db()).userId);
  const n = read.lines.length;
  return after(r, n === 1 ? "Entry sent to the show office. It's on your total below." : `${n} entries sent to the show office. They're on your total below.`, ...entryPages(s));
}
