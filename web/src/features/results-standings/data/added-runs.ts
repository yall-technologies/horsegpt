import "server-only";
import { db } from "@core/data/db";
import { bestRules } from "@/lib/data/best-rules";
import type { Checked, Seen } from "../domain/added";
import { oddOf, type Odd } from "../domain/odd-run";
import type { Votes } from "../domain/trust";

const COLS = "id, owner_id, animal_id, horse_name, rider_name, event_id, event_name, class_name, division, discipline, run_on, time_text, time_seconds, score, place, money_cents, verification, verified_at, visibility";
type Row = {
  id: string; owner_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; event_id: string | null; event_name: string | null; class_name: string | null;
  division: string | null; discipline: string | null; run_on: string; time_text: string | null; time_seconds: number | null; score: number | null; place: number | null; money_cents: number; verification: Checked; verified_at: string | null; visibility: Seen;
};
export type AddedRun = Row & { votes: Votes; for_me: boolean; odd: Odd[] };
type Check = { run_id: string; said_right: number; said_wrong: number; mine: Votes["mine"]; for_me: boolean };

/** Runs riders added: mine, the ones waiting for my show, and the ones other members share. Null when they didn't load. */
export async function addedRuns(most: number): Promise<{ mine: AddedRun[]; waiting: AddedRun[]; others: AddedRun[] } | null> {
  const { sb, userId } = await db();
  if (!userId) return { mine: [], waiting: [], others: [] };
  const runs = () => sb.from("app_runs").select(COLS).order("run_on", { ascending: false }).limit(most);
  const lists = await Promise.all([runs().eq("owner_id", userId), runs().neq("owner_id", userId).eq("verification", "pending"), runs().neq("owner_id", userId).eq("visibility", "members")]);
  const failed = lists.find((l) => l.error)?.error;
  if (failed) { console.error("added runs", failed.message); return null; }
  const [mine, pending, shared] = lists.map((l) => (l.data ?? []) as Row[]) as [Row[], Row[], Row[]];
  const all = [...new Map([...mine, ...pending, ...shared].map((r) => [r.id, r])).values()];
  const [got, rules] = await Promise.all([sb.rpc("app_run_checks", { p_runs: all.map((r) => r.id) }), bestRules()]);
  if (got.error) { console.error("added run checks", got.error.message); return null; }
  const checks = new Map(((got.data ?? []) as Check[]).map((c) => [c.run_id, c]));
  const full = (r: Row): AddedRun => { const c = checks.get(r.id); return { ...r, votes: { right: Number(c?.said_right ?? 0), wrong: Number(c?.said_wrong ?? 0), mine: c?.mine ?? null }, for_me: c?.for_me ?? false, odd: oddOf(r, all, rules) }; };
  return { mine: mine.map(full), waiting: pending.map(full).filter((r) => r.for_me), others: shared.map(full) };
}
