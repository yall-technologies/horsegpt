import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { getPerson } from "@/lib/data/entities";
import { resultLists } from "@/lib/data/result-lists";
import { resultRefs } from "@/lib/entity-core";
import type { ResultLine } from "@/lib/data/results-read";

export type MyLists = { state: "ok" | "error" | "none"; lines: ResultLine[]; pages: { slug: string; name: string }[] };

/** The published runs of the person pages this member has claimed as their own. One run listed by two sources is only taken from the first. */
export const myLists = cache(async (): Promise<MyLists> => {
  const { sb, userId } = await db();
  if (!userId) return { state: "none", lines: [], pages: [] };
  const links = await sb.from("registry_links").select("slug, page_name").eq("user_id", userId).eq("kind", "person").eq("role", "self").eq("status", "active");
  if (links.error) { console.error("my claimed pages", links.error.message); return { state: "error", lines: [], pages: [] }; }
  const pages = ((links.data ?? []) as { slug: string; page_name: string }[]).map((l) => ({ slug: l.slug, name: l.page_name }));
  if (!pages.length) return { state: "none", lines: [], pages };
  const people = await Promise.all(pages.map((p) => getPerson(p.slug)));
  const lists = await Promise.all(people.map((p) => resultLists("rider", resultRefs(p.rows[0]?.sources))));
  const failed = people.some((p) => p.state !== "ok") || lists.flat().some((l) => !l.res.ok);
  if (failed) return { state: "error", lines: [], pages };
  return { state: "ok", lines: withoutRepeats(lists.flat().map((l) => (l.res.ok ? l.res.data : []))), pages };
});

/** Lists are never added up blindly: a later list only brings the runs, by day, horse, time and place, the earlier ones don't have. */
function withoutRepeats(lists: ResultLine[][]): ResultLine[] {
  const seen = new Set<string>();
  const out: ResultLine[] = [];
  for (const list of lists) {
    const fresh = list.map((l) => [[l.event_date, l.horse?.toLowerCase(), l.time_sec ?? l.score, l.place].join("|"), l] as const).filter(([k]) => !seen.has(k));
    for (const [k, l] of fresh) { seen.add(k); out.push(l); }
  }
  return out;
}
