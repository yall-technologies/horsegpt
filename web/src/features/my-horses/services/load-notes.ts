import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { memberCards } from "@/lib/data/page-people-shared";
import { LIST } from "../config/limits";
import type { PedigreeNote } from "../domain/pedigree-note";
import { ownRef } from "@/lib/horse-ref";

type Row = { id: string; author_id: string; body: string; visibility: "private" | "members"; created_at: string };

/** Pedigree notes on a horse: mine, and the ones other members shared. */
export async function loadNotes(ref: string, me: string): Promise<Loaded<PedigreeNote>> {
  const sb = await supabaseServer();
  const own = ownRef(ref);
  const all = sb.from("pedigree_notes").select("id,author_id,body,visibility,created_at");
  const r = await loadRows<Row>((own ? all.eq("animal_id", own) : all.eq("registry_horse_id", ref)).order("created_at", { ascending: false }).limit(LIST.notes));
  const names = await memberCards(r.rows.filter((n) => n.author_id !== me).map((n) => n.author_id));
  return { ...r, rows: r.rows.map((n) => ({ id: n.id, body: n.body, shared: n.visibility === "members", mine: n.author_id === me, who: names.get(n.author_id)?.name ?? null, at: n.created_at })) };
}
