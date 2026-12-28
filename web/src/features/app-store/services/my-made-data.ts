import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { MadeData } from "../domain/made-app";

export async function myMadeData() {
  return loadRows<MadeData>((await supabaseServer()).rpc("my_mini_app_data"));
}
