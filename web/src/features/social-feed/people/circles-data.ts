import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { memberHandles } from "./handles";

// SO-05: circles a member joined through a shared record (a horse in the same program), and who else is in each.
export type Circle = { circle_kind: string; circle_id: string; name: string | null; why: string | null; members: number };
export type CircleMate = { user_id: string; name: string | null; why: string | null; handle: string | null };

export async function myCircles(): Promise<Loaded<Circle>> {
  const sb = await supabaseServer();
  return loadRows<Circle>(sb.rpc("my_circles"));
}

export async function circleMates(kind: string, circleId: string, limit: number): Promise<Loaded<CircleMate>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<CircleMate, "handle">>(sb.rpc("circle_people", { p_kind: kind, p_circle: circleId, p_limit: limit }));
  const h = await memberHandles(r.rows.map((x) => x.user_id));
  return { ...r, rows: r.rows.map((x) => ({ ...x, handle: h.get(x.user_id) ?? null })) };
}
