"use server";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { kindOf } from "@/lib/care-kinds";
import { LOOK_AT_PAPER, positiveCoggins, READS_POSITIVE, savedWarning } from "@/lib/coggins-saved";
import { getTz } from "@core/config/tz";
import { send } from "../data/call";
import { healthLists } from "../data/lists";
import { boxesOf, readBoxes } from "../domain/read-boxes";
import { matchFilePrivacy } from "../services/file-privacy";
import { linksStillOut } from "../services/links-still-out";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

const TITLE_LETTERS = 120;

/** Saves a change to a record. What it said before is kept by the database, whoever changes it. */
export async function fixRecordAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const text = (k: string) => String(f.get(k) ?? "").trim();
  const date = text("date"), title = text("title").slice(0, TITLE_LETTERS), next = text("next_due_on"), until = text("expires_on");
  if (!isYmd(date)) return { ok: false, message: "Pick the date it happened." };
  if (date > addDays(todayIn(await getTz()), 1)) return { ok: false, message: "That date is in the future." };
  if ((next && !isYmd(next)) || (until && !isYmd(until))) return { ok: false, message: "One of the dates isn't right." };
  if (next && next < date) return { ok: false, message: "The next one can't be due before this one happened." };
  const kind = kindOf(text("kind"), (await healthLists()).kinds);
  const change = {
    occurred_on: date, title: title || null, details: readBoxes(f, boxesOf(kind)),
    ...(f.has("next_due_on") ? { next_due_on: next || null } : {}), ...(f.has("expires_on") ? { expires_on: until || null } : {}),
    ...(f.has("can_hide") ? { only_me: f.get("only_me") === "1" } : {}),
  };
  const saved = await send<number>("care_record_fix", { p_id: text("id"), p: change, p_version: Number(text("version")) || null, p_tz: await getTz() });
  if (!saved.ok) return { ok: false, message: saved.error };
  const unsure = f.has("can_hide") ? await matchFilePrivacy(text("id")) : "";
  await showAgain(text("horse"));
  const hidNow = f.get("only_me") === "1" && f.get("was_hidden") !== "1";
  const said = ["Changed. What it said before is under History.", unsure, hidNow && (await linksStillOut(text("horse")))].filter((s): s is string => !!s);
  if (positiveCoggins(text("kind"), change.details.result)) return savedWarning(...said, READS_POSITIVE, LOOK_AT_PAPER);
  return { ok: true, message: said.join(" ") };
}
