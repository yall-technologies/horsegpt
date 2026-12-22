import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { parseFlyerText } from "../domain/flyer-import";
import { spacedDraw, drawHonorsGap } from "../domain/spaced-draw";
import { markConflicts, officialWinner } from "../domain/timing-winner";
import { gateQrReady } from "../domain/gate-ready";
import { divisionCuts, necStatus, payoutSum, placeInDivision, splitPayouts } from "../domain/payouts";
import { OFFICE_LIMITS } from "../config/office-limits";

type FlyerRow = { id: string; parsed_json: Record<string, unknown>; status: string };
type DrawRow = { rider_id: string; run_slot: number; gap_runs: number };
type TimingRow = { id: string; source_kind: "laser" | "split" | "manual"; official_scorer: boolean; time_ms: number };
type PayRow = { money_cents: number };
type NecRow = { paid_cents: number; threshold_cents: number; status: string };
type ShowRow = { id: string; event_uuid: string; title: string; town: string | null; starts_on: string; claim_status: string };
type RuleRow = { rule_key: string; rule_int: number };

export async function loadOffice() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [shows, flyers, draws, timing, pays, nec, rules] = await Promise.all([
    loadRows<ShowRow>(sb.from("lane2_shows").select("id,event_uuid,title,town,starts_on,claim_status").neq("status", "hidden").limit(1)),
    loadRows<FlyerRow>(sb.from("lane2_flyers").select("id,parsed_json,status").order("id", { ascending: false }).limit(1)),
    loadRows<DrawRow>(sb.from("lane2_draws").select("rider_id,run_slot,gap_runs")),
    loadRows<TimingRow>(sb.from("lane2_timing_hooks").select("id,source_kind,official_scorer,time_ms")),
    loadRows<PayRow>(sb.from("lane2_payouts").select("money_cents").eq("status", "posted")),
    loadRows<NecRow>(sb.from("lane2_nec_tracker").select("paid_cents,threshold_cents,status")),
    loadRows<RuleRow>(sb.from("lane2_rules").select("rule_key,rule_int").eq("status", "active")),
  ]);
  const ruleMap = new Map(rules.rows.map((r) => [r.rule_key, r.rule_int]));
  const drawGapRuns = ruleMap.get("draw_gap_runs") ?? OFFICE_LIMITS.drawGapRuns;
  const divisionFour = ruleMap.get("division_four") ?? OFFICE_LIMITS.divisionFour;
  const necRuleCents = ruleMap.get("nec_threshold_cents") ?? OFFICE_LIMITS.necThresholdCents;
  const show = shows.rows[0] ?? null;
  const flyerJson = flyers.rows[0]?.parsed_json ?? {};
  const flyerText = typeof flyerJson.text === "string" ? flyerJson.text : "";
  const flyer = flyerText ? parseFlyerText(flyerText) : {
    title: show?.title ?? "", town: show?.town ?? "", startsOn: show?.starts_on ?? "", classes: [] as string[],
  };
  const riders = [...new Set(draws.rows.map((d) => d.rider_id))].map((riderId) => ({
    riderId, horseCount: draws.rows.filter((d) => d.rider_id === riderId).length,
  }));
  const draw = riders.length ? spacedDraw(riders, drawGapRuns) : [];
  const hooks = timing.rows.map((row) => ({
    id: row.id, sourceKind: row.source_kind, officialScorer: row.official_scorer, timeMs: row.time_ms,
  }));
  const marked = hooks.length ? markConflicts(hooks) : { winnerId: null, conflictIds: [] as string[] };
  const official = hooks.length ? officialWinner(hooks) : null;
  const runs = timing.rows.map((row) => ({ riderId: row.id, timeMs: row.time_ms }));
  const pot = pays.rows.reduce((sum, row) => sum + row.money_cents, 0);
  const fastest = runs.length ? Math.min(...runs.map((row) => row.timeMs)) : 0;
  const cuts = fastest ? divisionCuts(fastest, divisionFour, OFFICE_LIMITS.halfSplitMs) : [];
  const placed = runs.filter((row) => placeInDivision(row.timeMs, cuts) <= divisionFour).length;
  const split = runs.length && pot > 0
    ? splitPayouts(runs, pot, OFFICE_LIMITS.firstPct, divisionFour)
    : [];
  const paid = nec.rows[0]?.paid_cents ?? 0;
  const threshold = nec.rows[0]?.threshold_cents ?? necRuleCents;
  let claimToken: string | null = null;
  if (show?.claim_status === "unclaimed") {
    const { data } = await sb.rpc("lane2_claim_invite", { p_kind: "show", p_id: show.id });
    claimToken = typeof data === "string" ? data : null;
  }
  return {
    me, show, flyer, claimToken, drawGapRuns, divisionFour,
    drawOk: draw.length ? drawHonorsGap(draw, drawGapRuns) : true,
    drawSlots: draw.length,
    winnerId: official?.id ?? marked.winnerId,
    payoutCount: split.length || placed,
    payoutCents: payoutSum(split.length ? split : pays.rows.map((r) => ({ riderId: "", division: "", place: 0, moneyCents: r.money_cents }))),
    nec: necStatus(paid, threshold),
    failed: shows.state === "error" || flyers.state === "error" || draws.state === "error" || timing.state === "error" || pays.state === "error" || nec.state === "error" || rules.state === "error",
  };
}

export async function loadGate() {
  const me = await getMe();
  const sb = await supabaseServer();
  const entries = await loadRows<{ horse_uuid: string; id: string }>(
    sb.from("lane2_entries").select("id,horse_uuid").limit(1),
  );
  const horseUuid = entries.rows[0]?.horse_uuid ?? null;
  const ready = horseUuid ? Boolean((await sb.rpc("lane2_coggins_ready", { p_horse: horseUuid })).data) : false;
  const gate = horseUuid
    ? gateQrReady(
      horseUuid,
      ready ? [{ fromType: "health_compliance_cert", relationType: "certifies", toUuid: horseUuid, isActive: true, validTo: null }] : [],
      new Date().toISOString(),
      `showday:${horseUuid}`,
    )
    : { open: false, reason: "no_horse" };
  return {
    me, horseUuid, ready: gate.open, reason: gate.reason, entryId: entries.rows[0]?.id ?? null,
    failed: entries.state === "error",
  };
}
