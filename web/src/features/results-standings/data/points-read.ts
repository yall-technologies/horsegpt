import "server-only";
import { supabaseServer } from "@core/supabase/server";

// W20 (RS-10): season points exactly as the director or association posted them (horsegpt.standings, loaded from
// their files). HorseGPT never works out points of its own here. Row security decides what each member sees.
export type Series = { organization: string; season: number; series: string | null };
export type PointsRow = { id: string; division: string | null; rank: number | null; rider_name: string | null; horse_name: string | null;
  points: number | null; money_cents: number | null; as_of: string | null; data_sources: { name: string | null } | null };

export async function postedSeries(limit: number): Promise<Series[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("standings").select("organization,season,series").order("season", { ascending: false }).limit(limit);
  const seen = new Map<string, Series>();
  for (const r of (data ?? []) as Series[]) seen.set(`${r.organization}|${r.season}|${r.series ?? ""}`, r);
  return [...seen.values()];
}

export async function postedPoints(s: Series, limit: number): Promise<{ ok: boolean; rows: PointsRow[] }> {
  const sb = await supabaseServer();
  let q = sb.from("standings").select("id,division,rank,rider_name,horse_name,points,money_cents,as_of,data_sources(name)")
    .eq("organization", s.organization).eq("season", s.season);
  q = s.series ? q.eq("series", s.series) : q.is("series", null);
  const { data, error } = await q.order("division").order("rank").limit(limit);
  return { ok: !error, rows: (data ?? []) as unknown as PointsRow[] };
}
