import "server-only";
import { me } from "@/lib/data/breeding-shared";
import { supabaseServer } from "@core/supabase/server";

/** Am I under 18? Then a linked parent signs for me, and the signing forms stay away. */
export async function amMinor(): Promise<boolean> {
  const [{ userId }, sb] = await Promise.all([me(), supabaseServer()]);
  return userId ? (await sb.rpc("is_minor_account", { p_user: userId })).data === true : false;
}
