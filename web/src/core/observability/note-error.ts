import { errorNote } from "./error-print";

/** Counts a server error, so the same one many times becomes one admin task. A failed count never makes the error worse. */
export async function noteError(error: unknown, path: string): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { supabaseService } = await import("@core/supabase/service");
    const { print, area, title } = await errorNote(error, path);
    await supabaseService()?.rpc("svc_error_note", { p_print: print, p_area: area, p_title: title });
  } catch { /* the error itself is already reported */ }
}
