"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text, whole } from "../domain/form-parts";

export const saveRules: BizAction = async (_, f) => {
  const offer = text(f, "offer");
  if (!isId(offer)) return STALE;
  return told(await send("booking_rules_set", { p_offer: offer, p: {
    page: text(f, "page"), yes_at_once: f.get("yes_at_once") === "on", needs_address: f.get("needs_address") === "on", gap_minutes: whole(f, "gap_minutes"), notice_hours: whole(f, "notice_hours"),
    ahead_days: whole(f, "ahead_days"), cancel_hours: whole(f, "cancel_hours"), again_weeks: whole(f, "again_weeks"),
  } }), "Rules saved. Bookings already made keep their times.");
};
export const waitForDay: BizAction = async (_, f) => {
  const on = f.get("on") !== "no", day = text(f, "day");
  if (!isId(text(f, "offer"))) return STALE;
  if (!day) return no("Pick a day first.");
  return told(await send("biz_wait", { p_offer: text(f, "offer"), p_day: day, p_on: on }), on ? "You're on the list. We tell you if a time opens up that day." : "You're off the list.");
};
const OUTCOME: Record<string, string> = { done: "Marked as done. They can leave a review.", client_no_show: "Marked as a no-show.", pro_no_show: "Marked. They were told you waited." };
export const sayOutcome: BizAction = async (_, f) => {
  const what = text(f, "outcome");
  return isId(text(f, "id")) && OUTCOME[what] ? told(await send("booking_outcome", { p_id: text(f, "id"), p_outcome: what }), OUTCOME[what]) : STALE;
};
export const addDayOff: BizAction = async (_, f) => {
  const from = text(f, "from");
  return from ? told(await send("biz_day_off_set", { p_from: from, p_to: text(f, "to") || from, p_why: text(f, "why") || null }), "Saved. Nobody can book those days.") : no("Pick the first day.");
};
export const dropDayOff: BizAction = async (_, f) => (isId(text(f, "id")) ? told(await send("biz_day_off_drop", { p_id: text(f, "id") }), "Those days are open again.") : STALE);
export const givePass: BizAction = async (_, f) => {
  if (!isId(text(f, "offer")) || !isId(text(f, "client"))) return no("Pick the client first.");
  if (!whole(f, "total")) return no("How many visits are in the pack?");
  return told(await send("biz_pass_give", { p_offer: text(f, "offer"), p_client: text(f, "client"), p_total: whole(f, "total"), p_note: text(f, "note") || null, p_until: text(f, "good_until") || null }), "They have it now. Each booking uses one.");
};
