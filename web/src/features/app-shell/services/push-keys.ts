import "server-only";
import { notifier } from "@core/notify/notifier";
import type { AlertKeys } from "@core/notify/types";
import { supabaseService } from "@core/supabase/service";

/** The app's signing keys for phone alerts. Made once, the first time they're needed, and kept in the private part of the database. */
export async function pushKeys(): Promise<AlertKeys | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const kept = await sb.rpc("svc_push_keys");
  if (kept.error) return null;
  const have = (kept.data as AlertKeys[])[0];
  if (have) return have;
  const made = notifier().alert.makeKeys();
  const { data, error } = await sb.rpc("svc_push_keys", { p_public: made.public_key, p_private: made.private_key });
  return error ? null : (data as AlertKeys[])[0] ?? null;
}
