import "server-only";
import { AppPage, Sb, like } from "../domain/app-records-shared";

export async function findAppPages(sb: Sb, name: string, kind?: string, limit = 5): Promise<AppPage[]> {
  let q = sb.from("profiles").select("id,slug,kind,name,city,state,about").ilike("name", like(name)).limit(limit);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) { console.error("app pages", error.message); return []; }
  return (data ?? []) as AppPage[];
}
