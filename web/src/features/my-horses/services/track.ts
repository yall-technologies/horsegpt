import "server-only";
import { supabaseService } from "@core/supabase/service";

// Add to one tracked My Horses measurement from the server (visitors' pages too). Counts only, never names or text.
// Fire and forget: a failure here never stops a save and is never retried.
export async function track(measure: string, dim = "", value = 1): Promise<void> {
  try {
    await supabaseService()?.rpc("my_horses_track", { p_measure: measure, p_dim: dim, p_value: value });
  } catch {
    // Telemetry is never allowed to break the screen.
  }
}
