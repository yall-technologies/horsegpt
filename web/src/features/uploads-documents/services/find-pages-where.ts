import "server-only";
import { AppPage, Sb, like } from "../domain/app-records-shared";
import { PAGE_COLS, PageWhere, byWords, disciplineSpellings, fitsDiscipline, isListing, searchWords, stateCode } from "../domain/page-filter";

// Read when no page holds the discipline as typed, to find near spellings such as "barrels" for "Barrel racing".
const NEAR_PAGES = 200;

/** Pages by what they are, where they are and what they do, not only by name. Null when the lookup itself failed. */
export async function findPagesWhere(sb: Sb, where: PageWhere, kind: string | undefined, limit: number): Promise<AppPage[] | null> {
  const { city, state, discipline } = where;
  const words = searchWords(where.words);
  const pages = (most: number) => {
    let q = sb.from("profiles").select(PAGE_COLS).order("name").limit(most);
    if (kind) q = q.eq("kind", kind);
    if (isListing(where)) q = q.eq("is_minor", false);
    if (words) { const [any, listed] = byWords(like(words)); q = q.or(any).or(listed); }
    if (city) q = q.ilike("city", like(city));
    if (state) q = q.ilike("state", stateCode(state) ?? like(state));
    return q;
  };
  const { data, error } = await (discipline ? pages(limit).overlaps("disciplines", disciplineSpellings(discipline)) : pages(limit));
  if (error) { console.error("app pages", error.message); return null; }
  if (data?.length || !discipline) return (data ?? []) as AppPage[];
  const near = await pages(NEAR_PAGES).not("disciplines", "is", null);
  if (near.error) { console.error("app pages", near.error.message); return null; }
  return ((near.data ?? []) as AppPage[]).filter((p) => fitsDiscipline(discipline, p.disciplines)).slice(0, limit);
}
