import "server-only";
import { cache } from "react";
import { barnRows } from "./rows";

export type Repair = {
  id: string; title: string; details: string | null; priority: number; state: "open" | "doing" | "waiting" | "done"; place_id: string | null; equipment_id: string | null; user_id: string | null;
  outside_pro: string | null; due_on: string | null; cost_cents: number | null; photo_paths: string[]; repeat_every: string; repeat_days: number | null; done_at: string | null; created_at: string;
};
const COLUMNS = "id,title,details,priority,state,place_id,equipment_id,user_id,outside_pro,due_on,cost_cents,photo_paths,repeat_every,repeat_days,done_at,created_at";

export const allRepairs = cache(async (barn: string) => barnRows<Repair>("barn_repairs", COLUMNS, barn, { newest: true }));
/** What still needs fixing, the most urgent first. */
export const openRepairs = async (barn: string) =>
  (await allRepairs(barn)).rows.filter((r) => r.state !== "done").sort((a, b) => a.priority - b.priority || (a.due_on ?? "9").localeCompare(b.due_on ?? "9"));
