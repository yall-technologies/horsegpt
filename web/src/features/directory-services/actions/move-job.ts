"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

const MOVED: Record<string, string> = { set: "Day set. They got an alert.", doing: "Marked as started.", done: "Marked as done.", paid: "Marked as paid.", off: "Called off. They got an alert.", no_show: "Marked as a no-show." };
export const moveJob: BizAction = async (_, f) => {
  const to = text(f, "to"), at = text(f, "set_for");
  if (!isId(text(f, "job")) || !MOVED[to]) return STALE;
  if (to === "set" && !at) return no("Pick the day and time first.");
  // The box sends the phone's own local time plus how far that is from UTC, so the moment is right wherever they stand.
  const when = at ? new Date(`${at}:00${text(f, "offset") || "Z"}`) : null;
  if (when && Number.isNaN(when.getTime())) return no("Pick the day and time again.");
  return told(await send("biz_job_move", { p_job: text(f, "job"), p_to: to, p_set_for: when?.toISOString() ?? null, p_note: text(f, "note") || null }), MOVED[to]);
};
