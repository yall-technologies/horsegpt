import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";
import { Child } from "../domain/parent-data-shared";

export async function myChildren() {
  return loadRows<Child>((await supabaseServer()).rpc("my_children"));
}
