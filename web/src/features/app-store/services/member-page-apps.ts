import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { PageApp } from "../domain/types";

/** The apps a member chose to show on their page. Never says what they pinned, hid or opened. */
export async function memberPageApps(userId: string) {
  return loadRows<PageApp>((await supabaseServer()).rpc("member_page_apps", { p_user: userId }));
}
