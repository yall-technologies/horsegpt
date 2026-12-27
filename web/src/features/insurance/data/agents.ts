import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Agent } from "../domain/quote";
import { SHOWN } from "../config/cover-limits";

type Row = { id: string; name: string; slug: string; city: string | null; state: string | null; claim_status: string | null };
const COLUMNS = "id,name,slug,city,state,claim_status";
const seen = (a: Row): Agent => ({ id: a.id, name: a.name, slug: a.slug, place: [a.city, a.state].filter(Boolean).join(", "), onHere: a.claim_status === "claimed" || a.claim_status === "verified" });

/** Insurance agents with a page in the directory. onHere: somebody runs the page, so they can be told or asked. */
export const insuranceAgents = cache(async (): Promise<Agent[]> => {
  const { sb } = await db();
  const r = await loadRows<Row>(sb.from("profiles").select(COLUMNS).eq("service_kind", "insurance").eq("visibility", "members").is("hidden_at", null).order("name").limit(SHOWN.agents));
  return r.rows.map(seen);
});
/** These pages, also ones past the end of the list. */
export async function agentsById(ids: string[]): Promise<Map<string, Agent>> {
  const want = [...new Set(ids)];
  if (!want.length) return new Map();
  const { sb } = await db();
  const r = await loadRows<Row>(sb.from("profiles").select(COLUMNS).in("id", want));
  return new Map(r.rows.map((a) => [a.id, seen(a)]));
}
