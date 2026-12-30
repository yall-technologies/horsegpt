import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Helper } from "../domain/account-care";

export async function myHelpers() {
  return loadRows<Helper>((await supabaseServer()).rpc("my_helpers"));
}
