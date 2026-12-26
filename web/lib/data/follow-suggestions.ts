import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { memberHandles } from "./handles";

type Row = { kind: "member" | "profile"; id: string; name: string; slug: string | null; city: string | null; state: string | null; follows_you: boolean; shared: number };
export type Suggestion = Omit<Row, "slug"> & { href: string };

/** Members and pages worth following: who follows me, and who the people I follow also follow (horsegpt.follow_suggestions). */
export async function listFollowSuggestions(): Promise<Loaded<Suggestion>> {
  const sb = await supabaseServer();
  const found = await loadRows<Row>(sb.rpc("follow_suggestions"));
  const handles = await memberHandles(found.rows.filter((r) => r.kind === "member").map((r) => r.id));
  const rows = found.rows.flatMap(({ slug, ...r }) => {
    const ref = r.kind === "member" ? handles.get(r.id) : slug;
    return ref ? [{ ...r, href: r.kind === "member" ? `/members/${ref}` : `/profiles/${ref}` }] : [];
  });
  return { ...found, rows };
}
