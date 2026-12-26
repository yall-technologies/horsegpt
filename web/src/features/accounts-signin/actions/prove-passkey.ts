"use server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { clientDataOk, counterOk, deviceCounter, signatureOk } from "../domain/passkey-check";
import { passkeyPart as part } from "../domain/passkey-input";
import type { PasskeyAnswer, PasskeyResult } from "../domain/passkey-types";
import { passkeyDb, requestHostName, takeChallenge } from "../server/passkey-store";

const Body = z.object({ challenge: part, credentialId: part, clientDataJSON: part, authenticatorData: part, signature: part });
const NO = { ok: false, message: "Face ID didn't match. Try again." } as const;

/** Records one good Face ID check. It opens one thing, for a few minutes. */
export async function provePasskey(input: PasskeyAnswer): Promise<PasskeyResult> {
  const me = await getMe();
  const sb = passkeyDb();
  const body = Body.safeParse(input);
  if (!me || !sb || !body.success) return NO;
  const { challenge, credentialId, ...answer } = body.data;
  const host = await requestHostName();
  const fresh = await takeChallenge(me.userId, "prove", challenge);
  const { data } = await sb.from("user_passkeys").select("id, public_key_spki, counter").eq("user_id", me.userId).eq("credential_id", credentialId).maybeSingle();
  const key = data as { id: string; public_key_spki: string; counter: number } | null;
  const counter = deviceCounter(answer.authenticatorData, host);
  if (!fresh || !key || counter === null || !counterOk(Number(key.counter), counter)) return NO;
  if (!clientDataOk(answer.clientDataJSON, { type: "webauthn.get", challenge, host }) || !signatureOk(key, answer)) return NO;
  const now = new Date().toISOString();
  const used = await sb.from("user_passkeys").update({ counter, last_used_at: now }).eq("id", key.id);
  const saved = await sb.from("passkey_challenges").update({ proven_at: now }).eq("id", fresh);
  return used.error || saved.error ? NO : { ok: true };
}
