import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { AdminAppReport } from "../domain/admin-types";

/** Open reports, the urgent ones first. */
export async function readAdminReports() {
  return loadRows<AdminAppReport>((await supabaseServer()).rpc("admin_app_reports"));
}
