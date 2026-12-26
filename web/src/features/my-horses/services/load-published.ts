import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { entityForName, getHorse, type EntityHit } from "@/lib/data/entities";
import { resultLists, type ResultList } from "@/lib/data/result-lists";
import { normName, resultRefs } from "@/lib/entity-core";

type Claimed = { kind: string; slug: string; page_name: string };
export type Published = { state: "claimed"; slug: string; lists: ResultList[] } | { state: "maybe"; hit: EntityHit } | { state: "none" };

async function listsOf(slug: string): Promise<ResultList[]> {
  const horse = (await getHorse(slug)).rows[0];
  return horse ? resultLists("horse", resultRefs(horse.sources, ["barrel", "equine"])) : [];
}

/** Published results for a member's horse. They show only from a public page this member has claimed under the same
 *  registered name; a page that only shares the name is offered as "is this yours?", never joined on its own. */
export async function publishedFor(name: string, mine: boolean): Promise<Published> {
  if (mine) {
    const sb = await supabaseServer();
    const claims = await loadRows<Claimed>(sb.rpc("registry_my_links"));
    const page = claims.rows.find((c) => c.kind === "horse" && normName(c.page_name) === normName(name));
    if (page) return { state: "claimed", slug: page.slug, lists: await listsOf(page.slug) };
  }
  const hit = await entityForName(name, "horse");
  return hit ? { state: "maybe", hit } : { state: "none" };
}
