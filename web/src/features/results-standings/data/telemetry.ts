import "server-only";
import { after } from "next/server";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import type { HealthRow, Tracked } from "../domain/telemetry";

// W28: screens add to a tracked measure after the answer is sent, so it never slows or breaks a page. The server
// writes it, so visitors on public pages count too; nothing about the person is kept. The Admin Studio reads the
// health card. The measures and their counting live in the database (20261219073800).
const APP = "results-standings";

/** Add to (or set) one tracked measure for today, after the response. Failures are ignored on purpose: telemetry never blocks a member. */
export function track(measure: Tracked, dim = "", value = 1): void {
  try {
    after(async () => {
      await supabaseService()?.rpc("telemetry_track" as never, { p_app: APP, p_measure: measure, p_dim: dim, p_value: value } as never);
    });
  } catch {
    // Outside a request (a script or test): nothing to count.
  }
}

/** The member opened Results today (the "days a week" return measure). */
export function opened(): void {
  try {
    after(async () => {
      const sb = await supabaseServer();
      await sb.rpc("results_opened" as never);
    });
  } catch {
    // Outside a request: nothing to count.
  }
}

export async function healthCard(): Promise<{ ok: boolean; rows: HealthRow[] }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("results_health_card" as never);
  return { ok: !error, rows: (data ?? []) as HealthRow[] };
}
