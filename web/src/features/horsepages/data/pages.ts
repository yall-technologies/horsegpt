import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { addressProblem, homeOf, type FoundPage, type MyPage } from "../domain/pages";

export const myPages = async (): Promise<Loaded<MyPage>> => loadRows<MyPage>((await supabaseServer()).rpc("my_horsepages"));
export const findPages = async (q: string): Promise<Loaded<FoundPage>> => loadRows<FoundPage>((await supabaseServer()).rpc("horsepages_find", { p_q: q }));

/** The page or horse a short address stands for, or null when there is none this person may open. */
export async function homeOfAddress(kind: "page" | "horse", address: string): Promise<string | null> {
  const { rows } = await loadRows<{ kind: "page" | "horse"; ref: string }>((await supabaseServer()).rpc("horsepage_home", { p_kind: kind, p_address: address }));
  return rows[0] ? homeOf(rows[0].kind, rows[0].ref) : null;
}

export async function putAddress(kind: string, id: string, address: string): Promise<{ address: string } | { error: string }> {
  const { data, error } = await (await supabaseServer()).rpc("horsepage_address", { p_kind: kind, p_id: id, p_address: address });
  return error ? { error: addressProblem(error.message) } : { address: String(data) };
}
