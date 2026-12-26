import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { SignIn } from "../domain/account-care";

export async function mySignIns() {
  return loadRows<SignIn>((await supabaseServer()).rpc("my_sign_ins"));
}
