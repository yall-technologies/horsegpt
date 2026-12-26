import "server-only";
import { generateVAPIDKeys } from "web-push";
import { supabaseService } from "@core/supabase/service";

type Keys = { public_key: string; private_key: string };

/** The app's signing keys for phone alerts. Made once, the first time they're needed, and kept in the private part of the database. */
export async function pushKeys(): Promise<Keys | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const kept = await sb.rpc("svc_push_keys");
  if (kept.error) return null;
  const have = (kept.data as Keys[])[0];
  if (have) return have;
  const made = generateVAPIDKeys();
  const { data, error } = await sb.rpc("svc_push_keys", { p_public: made.publicKey, p_private: made.privateKey });
  return error ? null : (data as Keys[])[0] ?? null;
}
