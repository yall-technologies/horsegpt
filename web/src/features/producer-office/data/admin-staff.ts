import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";

/** Only HorseGPT staff pass. The database checks again on every save. */
export async function requireProducerStaff(): Promise<void> {
  if (!(await getMe())?.isAdmin) notFound();
}
