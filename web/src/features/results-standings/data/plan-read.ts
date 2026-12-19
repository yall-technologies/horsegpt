import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { PastRun, PlanEvent } from "../domain/plan";

// W22 reads: upcoming events members can see (Events owns them; read only) and the member's own past runs.
export async function planInputs(today: string, limit: number, runLimit: number) {
  const sb = await supabaseServer(), uid = (await getMe())?.userId ?? "";
  const [ev, runs] = await Promise.all([
    sb.from("events").select("id,slug,name,starts_on,city,disciplines,entries_close_at").gte("starts_on", today)
      .neq("status", "draft").neq("status", "cancelled").is("hidden_at", null).order("starts_on").limit(limit),
    sb.from("app_runs").select("event_name,discipline,money_cents,place").eq("owner_id", uid).limit(runLimit),
  ]);
  return {
    ok: !ev.error && !runs.error,
    events: ((ev.data ?? []) as PlanEvent[]).map((e) => ({ ...e, disciplines: e.disciplines ?? [] })),
    runs: (runs.data ?? []) as PastRun[],
  };
}
