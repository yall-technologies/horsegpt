"use server";
import { getMe } from "@core/supabase/server";
import { phoneAlertsOn } from "../services/phone-alerts-on";
import { pushKeys } from "../services/push-keys";

/** The public half of the signing keys, which a phone needs before it can turn alerts on. Null while Admin has alerts off. */
export async function pushPublicKey(): Promise<string | null> {
  if (!(await getMe()) || !(await phoneAlertsOn())) return null;
  return (await pushKeys())?.public_key ?? null;
}
