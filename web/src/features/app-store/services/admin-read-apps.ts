import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { AdminAppRow } from "../domain/admin-types";

/** Every app with its switch and counts. The database answers admins only. */
export async function readAdminApps() {
  return loadRows<AdminAppRow>((await supabaseServer()).rpc("admin_app_list"));
}
