import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { LIST } from "../config/limits";
import type { Owned } from "../domain/horse-form";

export async function ownedNames(me: string): Promise<Owned[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id,name,barn_name").eq("owner_id", me).limit(LIST.owned);
  return (data ?? []) as Owned[];
}
