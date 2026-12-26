import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Consent } from "../domain/account-care";

export async function childConsents() {
  return loadRows<Consent>((await supabaseServer()).rpc("my_child_consents"));
}
