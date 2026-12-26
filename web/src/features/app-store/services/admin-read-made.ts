import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { AdminMadeRow } from "../domain/admin-types";

/** Member-made apps: the ones waiting to be checked, oldest first, or the ones shared now. */
export async function readAdminMade(scope: "waiting" | "live") {
  return loadRows<AdminMadeRow>((await supabaseServer()).rpc("admin_mini_apps", { p_scope: scope }));
}
