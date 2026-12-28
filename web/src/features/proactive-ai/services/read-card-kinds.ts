import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { CardKind } from "../domain/nudge-cards";

export async function readCardKinds() {
  const sb = await supabaseServer();
  return loadRows<CardKind>(sb.rpc("proactive_kinds"));
}
