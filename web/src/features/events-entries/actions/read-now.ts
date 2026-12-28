"use server";
import { requireStaff } from "../data/staff";
import { supabaseService } from "@core/supabase/service";
import { readLiveFlag } from "@core/policy/live-flag";
import { placeTowns } from "../services/place-towns";
import { readSources } from "../services/read-sources";
import { after } from "../services/after";
import { say, type FormResult } from "../domain/form";

const PAGE = "/admin/events";

export async function readNowAction(): Promise<FormResult> {
  await requireStaff();
  const svc = supabaseService();
  if (!svc) return say(false, "Server settings are missing.");
  if (!(await readLiveFlag("events_outside_pull"))) return say(false, "Reading sources is switched off. Turn on events_outside_pull in Admin, Switches.");
  const read = await readSources(svc), placed = await placeTowns(svc);
  if (!read.length) return say(false, `Nothing is due yet. ${placed} events put on the map.`);
  const bad = read.find((r) => r.problem);
  return after(bad ? { ok: false, error: `${bad.source}: ${bad.problem}` } : { ok: true, id: null }, `${read.map((r) => `${r.source}: ${r.seen} read, ${r.added} new`).join(". ")}. ${placed} put on the map.`, PAGE, "/events");
}
