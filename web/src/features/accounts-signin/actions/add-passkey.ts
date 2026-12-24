"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { PASSKEY_ALGORITHMS, clientDataOk, deviceCounter } from "../domain/passkey-check";
import type { NewPasskey, PasskeyResult } from "../domain/passkey-types";
import { mayChangeDevices, passkeyDb, requestHostName, takeChallenge } from "../server/passkey-store";

const part = z.string().min(16).max(4096);
const Body = z.object({
  challenge: part, credentialId: part, publicKey: part, clientDataJSON: part, authenticatorData: part,
  algorithm: z.number().refine((n) => (PASSKEY_ALGORITHMS as readonly number[]).includes(n)), label: z.string().trim().min(1).max(80),
});

/** Links this device after checking its answer. */
export async function addPasskey(input: NewPasskey): Promise<PasskeyResult> {
  const me = await getMe();
  const sb = passkeyDb();
  const body = Body.safeParse(input);
  if (!me || !sb || !body.success) return { ok: false, message: "That didn't link. Try again." };
  const { challenge, credentialId, publicKey, algorithm, clientDataJSON, authenticatorData, label } = body.data;
  const host = await requestHostName();
  const counter = deviceCounter(authenticatorData, host);
  const fresh = await takeChallenge(me.userId, "add", challenge);
  if (!fresh || counter === null || !clientDataOk(clientDataJSON, { type: "webauthn.create", challenge, host })) return { ok: false, message: "That check didn't match or ran out. Try again." };
  if (!(await mayChangeDevices(me.userId))) return { ok: false, message: "Check Face ID on a device you already linked first." };
  const { error } = await sb.from("user_passkeys").insert({ user_id: me.userId, credential_id: credentialId, public_key_spki: publicKey, algorithm, counter, device_label: label });
  if (error) return { ok: false, message: "That didn't link. Try again." };
  revalidatePath("/settings");
  return { ok: true };
}
