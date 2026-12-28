"use server";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isYmd } from "@/lib/care-dates";
import { TEXT, WIDE } from "../config/limits";
import { change } from "../data/call";
import { cents, id, isUuid, say, text, whole, type FormResult } from "../domain/form";
import { after } from "../services/after";

const STATUS = new Set(["planned", "confirmed", "out", "back", "cancelled"]);
export async function saveJobAction(_: FormResult, f: FormData): Promise<FormResult> {
  const job = id(f, "id"), event = text(f, "event"), tied = isUuid(event) ? event : null, name = text(f, "name", TEXT.title), starts = text(f, "starts_on"), ends = text(f, "ends_on"), head = whole(f, "head", 1, WIDE.head), status = text(f, "status");
  if (!tied && !name) return say(false, "Pick an event or type who it's for.");
  if (!tied && !isYmd(starts)) return say(false, "Pick the day it starts.");
  if (starts && ends && ends < starts) return say(false, "The last day can't be before the first.");
  if (Number.isNaN(head)) return say(false, "Head is a whole number.");
  const price = { per_head_cents: cents(f, "per_head"), per_run_cents: cents(f, "per_run"), flat_cents: cents(f, "flat") }, paid = text(f, "paid_on");
  if (Object.values(price).some((v) => Number.isNaN(v))) return say(false, "Type prices as dollars, like 25 or 12.50.");
  const r = await change<string>("stock_job_save", { p_id: job, p: { event_id: tied, name, place: text(f, "place", TEXT.title), starts_on: starts || null, ends_on: ends || null, barn_id: id(f, "barn"), used_for: text(f, "used_for", TEXT.word), head_wanted: head,
    contact: text(f, "contact", TEXT.contact), notes: text(f, "notes", TEXT.body), status: STATUS.has(status) ? status : null, tz: await getTz(), ...(f.has("flat") ? { bill: { ...price, paid_on: isYmd(paid) ? paid : null } } : {}) } });
  if (!r.ok || job) return after(r, "Saved.");
  after(r, "");
  redirect(`/stock/jobs/${r.id}`);
}
