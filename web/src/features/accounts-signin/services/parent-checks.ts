import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { ParentCheck } from "../domain/parent-links";

export async function parentChecks() {
  return loadRows<ParentCheck>((await supabaseServer()).rpc("admin_parent_checks"));
}
