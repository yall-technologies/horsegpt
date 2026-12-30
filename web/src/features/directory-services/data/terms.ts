import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { Term, TermList } from "../domain/types";

/** The words pages choose from. Staff change them in Admin; a word somebody proposed shows only to them until staff agree. */
export const bizTerms = cache(async () => {
  const sb = await supabaseServer();
  const { rows } = await loadRows<Term>(sb.from("biz_terms").select("id,list,key,label,fits,fields,sort").neq("state", "off").order("sort").order("label"));
  const of = (list: TermList, kind?: string | null) => rows.filter((t) => t.list === list && (!kind || t.fits.length === 0 || t.fits.includes(kind)));
  const label = (list: TermList, key: string) => rows.find((t) => t.list === list && t.key === key)?.label ?? key;
  const choices = (list: TermList, kind?: string | null): [string, string][] => of(list, kind).map((t) => [t.key, t.label]);
  return { of, label, choices };
});
export type BizTerms = Awaited<ReturnType<typeof bizTerms>>;
