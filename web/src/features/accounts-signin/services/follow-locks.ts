import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { FollowLock } from "../domain/parent-links";

export async function followLocks() {
  return loadRows<FollowLock>((await supabaseServer()).rpc("guardian_follow_locks"));
}
