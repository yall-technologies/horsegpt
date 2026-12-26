import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The email this member signs in with, and one still waiting to be confirmed. Null when the sign-in service didn't answer. */
export async function myEmail(): Promise<{ now: string | null; waiting: string | null } | null> {
  const { data, error } = await (await supabaseServer()).auth.getUser();
  if (error || !data.user) return null;
  return { now: data.user.email || null, waiting: data.user.new_email || null };
}
