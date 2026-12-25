import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { liveNumbers } from "@core/policy/live";
import { supabaseService } from "@core/supabase/service";

const CHALLENGE_BYTES = 32;
const MINUTE_MS = 60_000;

/** Keys and checks are written with the server key only. Null when this server has none. */
export const passkeyDb = supabaseService;

export const requestHostName = async () => ((await headers()).get("host") ?? "").toLowerCase();

export async function newChallenge(userId: string, purpose: "add" | "prove"): Promise<string | null> {
  const challenge = randomBytes(CHALLENGE_BYTES).toString("base64url");
  const { error } = (await passkeyDb()?.from("passkey_challenges").insert({ user_id: userId, purpose, challenge })) ?? { error: true };
  return error ? null : challenge;
}

/** Takes a question back once: a second answer to it, an old one or someone else's gets null. */
export async function takeChallenge(userId: string, purpose: "add" | "prove", challenge: string): Promise<string | null> {
  const { payout_face_id_minutes: minutes } = await liveNumbers(["payout_face_id_minutes"]);
  const since = new Date(Date.now() - minutes * MINUTE_MS).toISOString();
  const got = await passkeyDb()?.from("passkey_challenges").update({ answered_at: new Date().toISOString() })
    .eq("user_id", userId).eq("purpose", purpose).eq("challenge", challenge).is("answered_at", null).gt("created_at", since).select("id").maybeSingle();
  return (got?.data as { id: string } | null | undefined)?.id ?? null;
}

/** Linking a second device or taking one off needs a fresh check on a device already linked, so a stolen sign-in can't do it. */
export async function mayChangeDevices(userId: string): Promise<boolean> {
  const sb = passkeyDb();
  if (!sb) return false;
  const { count, error } = await sb.from("user_passkeys").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (error || count === null) return false;
  return count === 0 || (await sb.rpc("passkey_proof_use", { p_user: userId })).data === true;
}
