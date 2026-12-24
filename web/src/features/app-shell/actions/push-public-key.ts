"use server";
import { getMe } from "@core/supabase/server";
import { pushKeys } from "../services/push-keys";

/** The public half of the signing keys, which a phone needs before it can turn alerts on. Null while alerts aren't set up. */
export async function pushPublicKey(): Promise<string | null> {
  if (!(await getMe())) return null;
  return (await pushKeys())?.public_key ?? null;
}
