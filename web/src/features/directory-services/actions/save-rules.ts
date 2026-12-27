"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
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
