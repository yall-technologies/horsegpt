import "server-only";
import { AppPage, Sb, like } from "../domain/app-records-shared";
import { PAGE_COLS } from "../domain/page-filter";
import { findPagesWhere } from "./find-pages-where";

export async function findAppPages(sb: Sb, name: string, kind?: string, limit = 5): Promise<AppPage[]> {
  const wider = await findPagesWhere(sb, { words: name }, kind, limit);
  if (wider) return wider;
  let q = sb.from("profiles").select(PAGE_COLS).ilike("name", like(name)).limit(limit);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) { console.error("app pages", error.message); return []; }
  return (data ?? []) as AppPage[];
}
