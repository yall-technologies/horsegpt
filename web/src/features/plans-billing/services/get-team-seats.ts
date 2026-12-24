import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { MyPlan } from "../domain/my-plan";
import type { TeamSeat } from "../domain/team-seats";

/** Everyone on my Business plan, with seats used and bought. No rows unless I run the team: the database refuses the rest. */
export async function getTeamSeats(plan: MyPlan | null): Promise<Loaded<TeamSeat>> {
  if (plan?.plan_slug !== "business" || !plan.subscription_id) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<TeamSeat>(sb.rpc("team_seat_list", { p_sub: plan.subscription_id }));
}
