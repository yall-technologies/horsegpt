import { signalArea } from "./signal-area";

/** Counts a page or address that crashed on the server. A failed count never makes the crash worse. */
export async function noteCrash(path: string): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { supabaseService } = await import("@core/supabase/service");
    await supabaseService()?.rpc("svc_signal_crash", { p_area: signalArea(path) });
  } catch { /* the error itself is already reported */ }
}
