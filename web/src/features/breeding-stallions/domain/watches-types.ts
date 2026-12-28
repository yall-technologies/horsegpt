import type { BreedingStatus } from "@/lib/data/breeding-types";
export type Watcher = { id: string; name: string | null };
export type Watch = {
  breeding_id: string; level: 1 | 2; mare_animal_id: string | null; mare_name: string | null; stallion_name: string | null; status: BreedingStatus; last_bred: string | null; due_on: string | null; foaled_on: string | null;
  alarm_id: string | null; alarm_at: string | null; alarm_source: "person" | "device" | null; alarm_note: string | null; alarm_by: string | null; taken_by: string | null; taken_at: string | null;
  device_on: boolean | null; device_heard: string | null; device_quiet: boolean | null; team: Watcher[];
};
export type Device = { token: string; is_on: boolean; heard_at: string | null };
export type PastAlarm = { id: string; source: "person" | "device"; raised_at: string; ended_at: string | null; ended_as: "foaled" | "false_alarm" | "still_watching" | null; note: string | null };
