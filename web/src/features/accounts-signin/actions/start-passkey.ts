"use server";
import { getMe } from "@core/supabase/server";
import { passkeySite } from "../domain/passkey-check";
import type { PasskeyStart } from "../domain/passkey-types";
import { newChallenge, passkeyDb, requestHostName } from "../server/passkey-store";

/** A one-time question for the device to sign, with the devices already linked. */
export async function startPasskey(purpose: "add" | "prove"): Promise<PasskeyStart | null> {
  const me = await getMe();
  const sb = passkeyDb();
  if (!me || !sb || (purpose !== "add" && purpose !== "prove")) return null;
  const [challenge, keys, host] = await Promise.all([
    newChallenge(me.userId, purpose),
    sb.from("user_passkeys").select("credential_id").eq("user_id", me.userId),
    requestHostName(),
  ]);
  if (!challenge || keys.error) return null;
  const known = (keys.data as { credential_id: string }[]).map((k) => k.credential_id);
  return { challenge, site: passkeySite(host), userId: me.userId, name: `${me.firstName} ${me.lastName}`.trim() || "HorseGPT member", known };
}
