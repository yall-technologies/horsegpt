import "server-only";
import { loadRows } from "@core/data/safe";
import type { supabaseServer } from "@core/supabase/server";
import type { HelpPage } from "../domain/app-help";

/** The published help articles staff keep, the same ones the Help page shows. None when they can't be read. */
export async function helpPages(sb: Awaited<ReturnType<typeof supabaseServer>>): Promise<HelpPage[]> {
  return (await loadRows<HelpPage>(sb.rpc("help_list"))).rows;
}
