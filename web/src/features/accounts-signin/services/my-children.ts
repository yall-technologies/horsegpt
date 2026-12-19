import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { Child } from "../domain/parent-data-shared";

export async function myChildren() {
  return loadRows<Child>((await supabaseServer()).rpc("my_children"));
}
