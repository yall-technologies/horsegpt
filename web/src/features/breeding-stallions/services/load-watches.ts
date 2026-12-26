import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { BreedingStatus } from "@/lib/data/breeding-types";

export type Watcher = { id: string; name: string | null };
export type Watch = {
  breeding_id: string; level: 1 | 2; mare_animal_id: string | null; mare_name: string | null; stallion_name: string | null; status: BreedingStatus; last_bred: string | null; due_on: string | null; foaled_on: string | null;
  alarm_id: string | null; alarm_at: string | null; alarm_source: "person" | "device" | null; alarm_note: string | null; alarm_by: string | null; taken_by: string | null; taken_at: string | null;
  device_on: boolean | null; device_heard: string | null; device_quiet: boolean | null; team: Watcher[];
};
/** The mares whose watch I run (level 2) or am on (level 1), an open alarm first. */
export async function loadWatches(breedingId?: string): Promise<Loaded<Watch>> {
  const sb = await supabaseServer();
  return loadRows<Watch>(sb.rpc("my_foal_watches", { p_breeding: breedingId ?? null }));
}
export type Device = { token: string; is_on: boolean; heard_at: string | null };
/** Her alarm device's private address, for the people who run her watch. */
export async function loadDevice(breedingId: string): Promise<Device | null> {
  const sb = await supabaseServer();
  return (await loadRows<Device>(sb.rpc("foal_device", { p_breeding: breedingId }))).rows[0] ?? null;
}
export type PastAlarm = { id: string; source: "person" | "device"; raised_at: string; ended_at: string | null; ended_as: "foaled" | "false_alarm" | "still_watching" | null; note: string | null };
export async function loadPastAlarms(breedingId: string): Promise<PastAlarm[]> {
  const sb = await supabaseServer();
  return (await loadRows<PastAlarm>(sb.from("foal_alarms").select("id,source,raised_at,ended_at,ended_as,note").eq("breeding_id", breedingId).not("ended_at", "is", null).order("raised_at", { ascending: false }).limit(20))).rows;
}
