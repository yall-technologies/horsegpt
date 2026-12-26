import "server-only";
import { registryPedigree } from "@/lib/data/breeding";
import type { Ancestor } from "@/lib/registry";
import { supabaseService } from "@core/supabase/service";
import { graft, pathOf } from "../domain/pedigree";
import { tagToken } from "../domain/tag-view";

type Said = { name: string; registry_ref: string | null; rows: { side: string; name: string | null; registry_id: string | null }[] | null };
export type CardPedigree = { name: string; byPath: Map<string, Ancestor> };

/** The ancestors an open card shows. null: not open, or its maker didn't tick them. "down": something couldn't be read. */
export async function cardPedigree(typed: string, depth: number): Promise<CardPedigree | null | "down"> {
  const token = tagToken(typed);
  if (!token) return null;
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_card_pedigree", { p_token: token });
  if (error) return "down";
  const said = data as Said | null;
  if (!said) return null;
  const byPath = new Map<string, Ancestor>();
  const records = said.registry_ref ? [{ id: said.registry_ref, under: "" }] : [];
  for (const row of said.rows ?? []) {
    const under = pathOf(row.side);
    if (row.name) byPath.set(under, { gen: String(under.length), path: under, ancestor_name: row.name, ancestor_breed: null, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null });
    if (row.registry_id) records.push({ id: row.registry_id, under });
  }
  const found = await Promise.all(records.map(async (r) => ({ ...r, ...(await registryPedigree(r.id)) })));
  if (found.some((r) => r.problem)) return "down";
  // Nearest first, so a closer record's own word wins over a farther one's.
  for (const r of found.sort((a, b) => a.under.length - b.under.length))
    graft(byPath, r.under, r.rows.map((a): [string, Ancestor] => [a.path, { ...a, path: r.under + a.path, gen: String((r.under + a.path).length) }]), depth);
  return { name: said.name, byPath };
}
