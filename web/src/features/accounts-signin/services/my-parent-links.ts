import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { ParentLink } from "../domain/parent-links";

export async function myParentLinks() {
  return loadRows<ParentLink>((await supabaseServer()).rpc("my_parent_links"));
}
