import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { countMoneyOnce, moneyFingerprint, type MoneyRow } from "../domain/money-once";
import { simulateSidepotEarnings, type SimRun } from "../domain/earn-sim";
import { bear1989Bug, biologicalVeto, memberFirstOpen, publicBadge } from "../domain/match-veto";
import { lookupBarnName, oneMatchScore, rememberName, undoName } from "../domain/name-memory";
import { coverageFor, holdBucket, townlessHold } from "../domain/coverage-hold";
import { confirmResult, flagOrAppeal, nonRegisteredMatch } from "../domain/verify-layer";
import { dedupeCrossOrg, moneyCountInvariant } from "../domain/run-dedupe";
import { equistatCascade } from "../domain/equistat-cascade";
import { activeEdge, closePriorEdge } from "../domain/temporal-edge";
import { BEAR_FOAL_YEAR, STATBOOK_LIMITS } from "../config/statbook-limits";

type MoneyDb = { horse_uuid: string; result_on: string; show_label: string; round_label: string; place: number; money_cents: number };
type ProdRow = { id: string; producer_uuid: string; label: string; claim_status: string };
type NameRow = { alias: string; score: number; horse_uuid: string };
type HoldRow = { score: number; public_badge: string };
type RunRow = { horse_uuid: string; run_on: string; time_ms: number; money_cents: number };
type VerifyRow = { trust_layer: string; flag_status: string };
type RuleRow = { rule_key: string; rule_int: number };

export async function loadStatBook() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const [money, producers, names, holds, runs, verify, rules, edge] = await Promise.all([
    loadRows<MoneyDb>(sb.from("lane2_money_once").select("horse_uuid,result_on,show_label,round_label,place,money_cents").eq("status", "posted")),
    loadRows<ProdRow>(sb.from("lane2_unclaimed_producers").select("id,producer_uuid,label,claim_status")),
    loadRows<NameRow>(sb.from("lane2_name_memory").select("alias,score,horse_uuid").eq("status", "active")),
    loadRows<HoldRow>(sb.from("lane2_match_holds").select("score,public_badge").eq("status", "open")),
    loadRows<RunRow>(sb.from("lane2_run_dedupe").select("horse_uuid,run_on,time_ms,money_cents").eq("status", "kept")),
    loadRows<VerifyRow>(sb.from("lane2_result_verify").select("trust_layer,flag_status")),
    loadRows<RuleRow>(sb.from("lane2_rules").select("rule_key,rule_int").eq("status", "active")),
    horse ? sb.rpc("lane2_active_edge", { p_horse: horse.id, p_relation: "ridden_by" }) : Promise.resolve({ data: null }),
  ]);
  const ruleMap = new Map(rules.rows.map((r) => [r.rule_key, r.rule_int]));
  const simulatorYears = ruleMap.get("simulator_years") ?? STATBOOK_LIMITS.simulatorYears;
  const confirmHours = ruleMap.get("confirm_hours") ?? STATBOOK_LIMITS.confirmHours;
  const autoLinkMin = ruleMap.get("match_auto_link_min") ?? STATBOOK_LIMITS.autoLinkMin;
  const rows: MoneyRow[] = money.rows.map((row) => ({
    horseUuid: row.horse_uuid, resultOn: row.result_on, showLabel: row.show_label,
    roundLabel: row.round_label, place: row.place, moneyCents: row.money_cents,
  }));
  const once = countMoneyOnce(rows);
  const fingerprint = rows[0] ? moneyFingerprint(rows[0]) : "";
  const simRuns: SimRun[] = runs.rows.map((row) => ({
    horseUuid: row.horse_uuid, resultOn: row.run_on, timeMs: row.time_ms, potCents: row.money_cents,
  }));
  const year = new Date().getUTCFullYear();
  const sim = simulateSidepotEarnings(once.kept, year, simulatorYears, simRuns);
  const producer = producers.rows[0] ?? null;
  let claimToken: string | null = null;
  if (producer?.claim_status === "unclaimed") {
    const { data } = await sb.rpc("lane2_claim_invite", { p_kind: "producer", p_id: producer.id });
    claimToken = typeof data === "string" ? data : null;
  }
  const score = holds.rows[0]?.score ?? names.rows[0]?.score ?? 0;
  const aliases = names.rows.map((row) => ({
    scopeId: me?.userId ?? "", horseUuid: row.horse_uuid, alias: row.alias, aliasKind: "barn" as const, score: row.score,
  }));
  const remembered = horse && me
    ? rememberName(aliases, { scopeId: me.userId, horseUuid: horse.id, alias: callName(horse), aliasKind: "barn", score })
    : aliases;
  const barn = me && horse ? lookupBarnName(remembered, me.userId, callName(horse)) : null;
  const undone = me && horse ? undoName(remembered, callName(horse), me.userId) : remembered;
  const left = { name: horse ? callName(horse) : "Horse", foalYear: horse?.foalYear ?? null, sire: null, dam: null, registered: Boolean(horse?.registryRef), competeYear: year };
  const right = { name: horse ? callName(horse) : "Horse", foalYear: BEAR_FOAL_YEAR, sire: null, dam: null, registered: false, competeYear: year };
  const orgRuns = runs.rows.map((row) => ({
    horseUuid: row.horse_uuid, runOn: row.run_on, timeMs: row.time_ms, nameKey: horse ? callName(horse).toLowerCase() : "horse",
    orgKey: "member" as const, moneyCents: row.money_cents,
  }));
  const deduped = dedupeCrossOrg(orgRuns);
  const cascade = equistatCascade({
    horseUuid: horse?.id ?? "", showTitle: rows[0]?.showLabel ?? "", producerLabel: producer?.label ?? "",
    resultOn: rows[0]?.resultOn ?? "", place: rows[0]?.place ?? 1, moneyCents: rows[0]?.moneyCents ?? 0, roundLabel: rows[0]?.roundLabel ?? "",
  }, once.kept);
  const liveEdges = horse && typeof edge.data === "string"
    ? [{ fromUuid: horse.id, relationType: "ridden_by", toUuid: edge.data, validTo: null, isActive: true }]
    : [];
  const riddenBy = horse ? activeEdge(liveEdges, horse.id, "ridden_by") : null;
  const closedEdges = horse ? closePriorEdge(liveEdges, horse.id, "ridden_by", new Date().toISOString()) : [];
  return {
    me, horse, horseName: horse ? callName(horse) : "Horse",
    once, sim, producer, claimToken, score, fingerprint, barn, undone: undone.length,
    badge: publicBadge(score, autoLinkMin),
    windowOpen: memberFirstOpen(score, confirmHours, autoLinkMin),
    veto: biologicalVeto(left, right, STATBOOK_LIMITS.maxAge),
    bearBlocked: bear1989Bug(left, right, STATBOOK_LIMITS.maxAge),
    matchScore: oneMatchScore(remembered.map((row) => row.score)),
    coverage: coverageFor([], "wpra", String(year)),
    held: holdBucket(producer ? [{ displayName: producer.label, nameKey: producer.label.toLowerCase(), town: null }] : []),
    townless: producer ? townlessHold({ displayName: producer.label, nameKey: producer.label.toLowerCase(), town: null }) : false,
    verify: confirmResult((verify.rows[0]?.trust_layer as "member_upload" | "confirmed") ?? "member_upload", null),
    flag: flagOrAppeal((verify.rows[0]?.flag_status as "clear" | "flagged" | "appealed") ?? "clear", "resolve"),
    registered: nonRegisteredMatch(Boolean(horse?.registryRef), Boolean(barn)),
    deduped, invariant: moneyCountInvariant(deduped.kept, deduped.moneyCents, deduped.runCount),
    cascade, riddenBy, closedCount: closedEdges.length,
    failed: horses.state === "error" || money.state === "error" || producers.state === "error" || names.state === "error" || holds.state === "error" || runs.state === "error" || verify.state === "error" || rules.state === "error",
  };
}
