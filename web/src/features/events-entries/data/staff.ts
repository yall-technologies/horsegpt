import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";

/** Only HorseGPT staff pass. The database checks again on every staff call. */
export async function requireStaff(): Promise<void> {
  if (!(await getMe())?.isAdmin) notFound();
}
