import "server-only";
import { listShifts } from "@/lib/data/barn-deep";
import { barnRows } from "./rows";

export type Template = { id: string; name: string; starts: string; ends: string; days: number[]; people: number };
export type Swap = { id: string; event_id: string; occurs_at: string; from_user: string; to_user: string | null; state: "open" | "taken" | "approved" | "refused" | "dropped"; note: string | null };

export async function shiftDesk(barn: string, week: string) {
  const [shifts, templates, swaps] = await Promise.all([
    listShifts(barn, week), barnRows<Template>("shift_templates", "id,name,starts,ends,days,people", barn, { order: "starts" }), barnRows<Swap>("shift_swaps", "id,event_id,occurs_at,from_user,to_user,state,note", barn, { newest: true }),
  ]);
  return { shifts: shifts.rows, templates: templates.rows, swaps: swaps.rows.filter((s) => s.state === "open" || s.state === "taken") };
}
