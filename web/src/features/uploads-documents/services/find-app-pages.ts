import "server-only";
import { AppPage, Sb, like } from "../domain/app-records-shared";
import { PageWhere, disciplineSpellings, stateCode } from "../domain/page-filter";

const COLUMNS = "id,slug,kind,name,city,state,about,disciplines";

export async function findAppPages(sb: Sb, name: string, kind?: string, limit = 5): Promise<AppPage[]> {
  let q = sb.from("profiles").select(COLUMNS).ilike("name", like(name)).limit(limit);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) { console.error("app pages", error.message); return []; }
  return (data ?? []) as AppPage[];
}

/** Pages by what they are, where they are and what they do, not only by name. Null when the lookup itself failed. */
export async function findPagesWhere(sb: Sb, where: PageWhere, kind: string | undefined, limit: number): Promise<AppPage[] | null> {
  let q = sb.from("profiles").select(COLUMNS).order("name").limit(limit);
  if (kind) q = q.eq("kind", kind);
  if (where.words) { const w = like(where.words); q = q.or(`name.ilike.${w},about.ilike.${w},city.ilike.${w}`); }
  if (where.city) q = q.ilike("city", like(where.city));
  if (where.state) q = q.ilike("state", stateCode(where.state) ?? like(where.state));
  if (where.discipline) q = q.overlaps("disciplines", disciplineSpellings(where.discipline));
  const { data, error } = await q;
  if (error) { console.error("app pages", error.message); return null; }
  return (data ?? []) as AppPage[];
}
